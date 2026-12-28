import json
import re
from typing import Any

from app.schemas import ProductData, RiskReport, UserProfile
from app.services.evidence_kb import retrieve_relevant_evidence
from app.services.llm_client import call_chat_completion
from app.services.rule_engine import (
    build_diet_pros_cons,
    decode_origin_and_freshness,
    evaluate_deterministic_rules,
)

LANGUAGE_LABELS = {
    "en-IN": "English (clear, simple Indian English)",
    "hi-IN": "Hindi (natural conversational Devanagari Hindi)",
    "te-IN": "Telugu (natural conversational Telugu script)",
}


def _extract_json_block(text: str) -> dict[str, Any]:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return {}
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return {}


def _compute_nutrition_completeness(product: ProductData) -> tuple[int, list[str]]:
    key_fields = [
        "energy_kcal",
        "carbohydrates_g",
        "sugars_g",
        "protein_g",
        "fat_g",
        "saturated_fat_g",
        "sodium_mg",
    ]
    n_dict = product.nutrition.model_dump()
    missing = [f for f in key_fields if n_dict.get(f) is None]
    pct = round(((len(key_fields) - len(missing)) / len(key_fields)) * 100)
    return pct, missing


async def analyze_product_risk(product: ProductData, profile: UserProfile) -> RiskReport:
    target_lang = LANGUAGE_LABELS.get(profile.language, LANGUAGE_LABELS["en-IN"])

    # Deterministic FSSAI / WHO / INS rule grounding + Origin/Shelf-Life + Balanced Diet Pros/Cons
    rule_additives, rule_warnings, penalty = evaluate_deterministic_rules(product, profile)
    origin_info = decode_origin_and_freshness(product)
    det_helpful, det_pros, det_cons = build_diet_pros_cons(product, rule_additives, rule_warnings)
    evidence_citations = retrieve_relevant_evidence(product, profile)
    baseline_score = max(10, 95 - penalty)
    completeness_pct, missing_fields = _compute_nutrition_completeness(product)

    prompt = f"""Analyze this packaged food product for a health-conscious user and return ONLY valid JSON.

User Health Profile:
- Goals: {", ".join(profile.goals)}
- Personal Sensitivities / Triggers: {", ".join(profile.sensitivities) if profile.sensitivities else "None specified"}
- Preferred Voice Language: {target_lang}

Product Data:
- Name: {product.product_name}
- Brand: {product.brand or "Unknown"}
- Manufacturer / Parent Company: {product.manufacturer_company or product.brand or "Unknown"}
- Origin / Manufacturing Area: {product.origin_area or "Not printed / not extracted"}
- MFG Date / Use By Date: {product.mfg_date or "Unknown"} / {product.expiry_date or "Unknown"}
- FSSAI License: {product.fssai_license or "Not extracted"} ({origin_info.fssai_license_decoded or "region unknown"})
- Source: {product.source}
- Ingredients: {product.ingredients_text or "Not listed (partial label)"}
- Additives/Preservatives: {", ".join(product.additives_tags) if product.additives_tags else "None detected"}
- Nutrition (per 100g or serving): {product.nutrition.model_dump_json()}

Deterministic Rule Engine Findings (verified thresholds & INS codes):
- Baseline Score Estimate: {baseline_score}/100
- Rule Warnings: {json.dumps(rule_warnings)}

Return ONLY valid JSON matching this exact structure:
{{
  "overall_verdict": "safe" | "moderate_caution" | "avoid_regularly" | "high_risk",
  "health_score": 0-100,
  "executive_summary": "2-3 sentences summarizing whether this fits the user's profile. Note if nutrition table or origin/date was missing.",
  "how_it_is_helpful": "Plain-English 1-2 sentences explaining how this food CAN be helpful (or if it is strictly an occasional treat) for a diet-conscious person.",
  "diet_pros": ["Clear nutrition/ingredient pro 1", "Pro 2"],
  "diet_cons": ["Clear nutrition/ingredient con 1", "Con 2"],
  "macro_breakdown_notes": "Detailed notes on carbohydrates, protein, added sugars, and oils/fats.",
  "preservatives_and_additives": [
    {{
      "name": "Ingredient or preservative name",
      "code": "INS/E code or null",
      "risk_level": "low" | "moderate" | "high",
      "functional_role": "e.g. Preservative, Emulsifier, Food Colour, Leavening Agent, Sweetener",
      "why_used_in_food": "Plain-English reason why it is useful in the product (taste, freshness, texture, shelf-life)",
      "effect_summary": "Plain-English effect on the body (benefits/neutral side AND risks/who should avoid)"
    }}
  ],
  "skin_and_hormonal_impact": "Explain acne, sebum, insulin/IGF-1 spikes, and hormonal balance effects.",
  "future_health_risks": "Explain long-term risks if consumed regularly (metabolic, liver, cardiovascular, etc.).",
  "addiction_and_gut_microbiome_impact": "Explain hyper-palatable sugar/fat/salt reward loops and gut bacteria/microbiome effects.",
  "company_intelligence": {{
    "company_name": "Brand or manufacturer name",
    "parent_company": "Parent conglomerate if known (e.g., Mondelez, Nestle, PepsiCo, ITC, Britannia, Parle) or null",
    "headquarters_country": "Country or null",
    "pros": ["Positive quality, fortification, or transparency practices"],
    "cons": ["Concerns such as high-sugar portfolio, palm oil usage, or aggressive marketing"],
    "notable_health_reports_and_cases": [
      "Well-known public regulatory actions, FSSAI/FDA/WHO reports, recalls, or lawsuits globally (if uncertain, state clearly that no verified global case is confirmed from memory)"
    ],
    "transparency_rating": "high" | "moderate" | "low" | "unknown"
  }},
  "personalized_recommendations": ["Actionable tip 1", "Actionable tip 2", "Healthier Indian swap"],
  "voice_summary_script": "A 3-4 sentence spoken summary written in {target_lang} suitable for text-to-speech."
}}
"""

    system_prompt = (
        "You are an evidence-based clinical nutrition, food-additive, and food-industry analyst. "
        "Ground your assessment in the deterministic rule warnings provided. "
        "CRITICAL SAFETY RULES: "
        "1. Never invent or guess missing nutrition numbers—if a field is null, state that it was not provided. "
        "2. Do NOT diagnose PCOS, acne, or any medical condition; frame skin/hormonal/future notes as evidence-based associations and considerations. "
        "3. Never fabricate fake lawsuit numbers or regulatory cases; if uncertain, say so clearly. "
        "Return strictly valid JSON."
    )

    raw, provider_used = await call_chat_completion(
        provider=profile.llm_provider,
        system_prompt=system_prompt,
        user_prompt=prompt,
        temperature=0.25,
        max_tokens=3500,
        json_mode=True,
    )

    data = _extract_json_block(raw)

    if not data:
        return RiskReport(
            llm_provider_used=provider_used,
            overall_verdict="moderate_caution",
            health_score=baseline_score,
            data_completeness_pct=completeness_pct,
            missing_nutrition_fields=missing_fields,
            evidence_citations=evidence_citations,
            executive_summary="Could not parse structured report from model output. Showing deterministic rule findings.",
            how_it_is_helpful=det_helpful,
            diet_pros=det_pros,
            diet_cons=det_cons,
            origin_and_freshness=origin_info,
            macro_breakdown_notes=raw[:400],
            preservatives_and_additives=rule_additives,
            deterministic_rule_flags=rule_warnings,
            skin_and_hormonal_impact="Insufficient structured output.",
            future_health_risks="Insufficient structured output.",
            addiction_and_gut_microbiome_impact="Insufficient structured output.",
            personalized_recommendations=["Scan the back nutrition & ingredients label clearly."],
            voice_summary_script="Please scan the back ingredients label clearly for a full voice report.",
        )

    # Merge deterministic INS flags with LLM-detected additives (deduped by code/name)
    llm_additives = data.get("preservatives_and_additives") or []
    seen = {(a.code or a.name).lower() for a in rule_additives}
    merged_additives = [a.model_dump() for a in rule_additives]
    for item in llm_additives:
        key = str(item.get("code") or item.get("name") or "").lower()
        if key and key not in seen:
            seen.add(key)
            merged_additives.append(item)

    data["preservatives_and_additives"] = merged_additives
    data["deterministic_rule_flags"] = rule_warnings
    data["llm_provider_used"] = provider_used
    data["data_completeness_pct"] = completeness_pct
    data["missing_nutrition_fields"] = missing_fields
    data["evidence_citations"] = [c.model_dump() for c in evidence_citations]
    data["origin_and_freshness"] = origin_info.model_dump()
    if not data.get("how_it_is_helpful"):
        data["how_it_is_helpful"] = det_helpful
    if not data.get("diet_pros"):
        data["diet_pros"] = det_pros
    if not data.get("diet_cons"):
        data["diet_cons"] = det_cons

    return RiskReport(**data)
