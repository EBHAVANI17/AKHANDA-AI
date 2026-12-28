import json
import logging
import re
from typing import Any

from pydantic import ValidationError

from app.schemas import CompanyHealthIntelligence, ProductData, RiskReport, UserProfile
from app.services.allergens import match_allergens
from app.services.evidence_kb import retrieve_relevant_evidence
from app.services.languages import (
    LANGUAGES,
    fixed_message,
    llm_language,
    sensitivity_to_english,
    translate,
    uses_closest_voice,
)
from app.services.llm_client import call_chat_completion
from app.services.rule_engine import (
    RULE_ENGINE_VERSION,
    build_diet_pros_cons,
    decode_origin_and_freshness,
    evaluate_deterministic_rules,
    is_product_incomplete,
    nutrition_completeness,
)

logger = logging.getLogger(__name__)

def _extract_json_block(text: str) -> dict[str, Any]:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return {}
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return {}


INSUFFICIENT_SUMMARY = (
    "Not enough label data to score this product. Scan the ingredients list and nutrition table clearly."
)


def _verdict_for_score(score: int) -> str:
    if score < 40:
        return "high_risk"
    if score < 60:
        return "avoid_regularly"
    if score < 80:
        return "moderate_caution"
    return "safe"


async def analyze_product_risk(product: ProductData, profile: UserProfile) -> RiskReport:
    script_language = llm_language(profile.language)
    target_lang = f"{LANGUAGES[script_language].english_name} (natural, conversational, in its native script)"
    profile = profile.model_copy(
        update={
            "sensitivities": [
                s if s.isascii() else await sensitivity_to_english(s, profile.language) for s in profile.sensitivities
            ]
        }
    )

    # Deterministic FSSAI / WHO / INS rule grounding + Origin/Shelf-Life + Balanced Diet Pros/Cons
    rule_additives, rule_warnings, penalty = evaluate_deterministic_rules(product, profile)
    origin_info = decode_origin_and_freshness(product)
    det_helpful, det_pros, det_cons = build_diet_pros_cons(product, rule_additives, rule_warnings)
    evidence_citations = retrieve_relevant_evidence(product, profile)
    baseline_score = max(10, 95 - penalty)
    completeness_pct, missing_fields = nutrition_completeness(product)
    insufficient = is_product_incomplete(product)
    allergen_matches, _ = match_allergens(product, profile)
    # Every sensitivity we could not find is reported, including ones we do not recognise as an allergen
    not_found = [
        s for s in dict.fromkeys(profile.sensitivities)
        if s.strip() and not any(f"Sensitivity Match: '{s.strip()}'" in w for w in rule_warnings)
    ]

    def with_allergens(report: RiskReport) -> RiskReport:
        """Applied to every report, so no LLM reply can soften or hide an allergen match."""
        report.allergens_not_found = not_found
        report.language = profile.language
        report.closest_voice = uses_closest_voice(profile.language)
        report.allergen_alerts = [
            f"{m.sensitivity}: label mentions \"{m.found_term}\" (…{m.context}…)" for m in allergen_matches
        ]
        if allergen_matches:
            terms = ", ".join(dict.fromkeys(m.found_term for m in allergen_matches))
            report.overall_verdict = "high_risk"
            report.executive_summary = f"Allergy warning: this pack mentions {terms}. {report.executive_summary}"
            report.voice_summary_script = (
                f"{fixed_message('allergen', profile.language)} ({terms}) {report.voice_summary_script}"
            )
        return report

    def rules_only_report(provider_label: str) -> RiskReport:
        """Report built without any LLM text, for missing label data or failed providers."""
        unavailable = "Not available: this report uses label rules only."
        if insufficient:
            verdict, score = "insufficient_data", None
            summary, voice = INSUFFICIENT_SUMMARY, fixed_message("insufficient", profile.language)
        else:
            expired = origin_info.freshness_status == "expired"
            verdict, score = "high_risk" if expired else _verdict_for_score(baseline_score), baseline_score
            summary = "The AI explanation is unavailable. This score and the findings below come from label rules only."
            voice = f"{fixed_message('degraded', profile.language)} {baseline_score}."
            if expired:
                summary = f"{origin_info.freshness_note} {summary}"
        return with_allergens(RiskReport(
            llm_provider_used=provider_label,
            overall_verdict=verdict,  # type: ignore[arg-type]
            health_score=score,
            data_completeness_pct=completeness_pct,
            missing_nutrition_fields=missing_fields,
            evidence_citations=evidence_citations,
            executive_summary=summary,
            how_it_is_helpful=det_helpful,
            diet_pros=det_pros,
            diet_cons=det_cons,
            origin_and_freshness=origin_info,
            macro_breakdown_notes=unavailable,
            preservatives_and_additives=rule_additives,
            deterministic_rule_flags=rule_warnings,
            skin_and_hormonal_impact=unavailable,
            future_health_risks=unavailable,
            addiction_and_gut_microbiome_impact=unavailable,
            personalized_recommendations=["Scan the back nutrition & ingredients label clearly."] if insufficient else [],
            voice_summary_script=voice,
        ))

    rules_label = f"rule_engine_v{RULE_ENGINE_VERSION}"
    if not product.ingredients_text.strip() and insufficient and len(missing_fields) > 3:
        return rules_only_report(rules_label)  # nothing readable for an LLM to explain

    score_line = (
        "- Score: NOT AVAILABLE. Key label data is missing. Do not call this product safe, clean, or healthy, "
        "and do not state a score. Explain only what the available data shows."
        if insufficient
        else f"- Baseline Score Estimate: {baseline_score}/100"
    )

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
- Allergen Statement: {product.allergen_statement or "Not extracted"}
- Additives/Preservatives: {", ".join(product.additives_tags) if product.additives_tags else "None detected"}
- Nutrition (per 100g or serving): {product.nutrition.model_dump_json()}

Deterministic Rule Engine Findings (verified thresholds & INS codes):
{score_line}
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
        "3. Never say a product is free of an allergen or safe for an allergy; at most say it was not found in the text read. "
        "4. Never fabricate fake lawsuit numbers or regulatory cases; if uncertain, say so clearly. "
        "Return strictly valid JSON."
    )

    try:
        raw, provider_used = await call_chat_completion(
            provider=profile.llm_provider,
            system_prompt=system_prompt,
            user_prompt=prompt,
            temperature=0.25,
            max_tokens=3500,
            json_mode=True,
        )
    except RuntimeError as exc:
        logger.warning("Every LLM provider failed; returning rules-only report: %s", exc)
        return rules_only_report(rules_label)

    data = _extract_json_block(raw)
    if not data:
        logger.warning("LLM returned unparseable JSON; returning rules-only report")
        return rules_only_report(rules_label)

    # Merge deterministic INS flags with LLM-detected additives (deduped by code/name)
    llm_additives = data.get("preservatives_and_additives")
    if not isinstance(llm_additives, list):
        llm_additives = []
    def additive_key(code: Any, name: Any) -> str:
        number = re.search(r"\d{3,4}", str(code or ""))
        return number.group(0) if number else str(name or "").strip().lower()

    seen = {additive_key(a.code, a.name) for a in rule_additives}
    merged_additives = [a.model_dump() for a in rule_additives]
    for item in llm_additives:
        if not isinstance(item, dict):
            continue
        key = additive_key(item.get("code"), item.get("name"))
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

    script = data.get("voice_summary_script")
    if isinstance(script, str) and script_language != profile.language:
        data["voice_summary_script"] = await translate(script, script_language, profile.language) or script

    if insufficient:
        data["overall_verdict"] = "insufficient_data"
        data["health_score"] = None
        data["how_it_is_helpful"] = det_helpful
        data["diet_pros"] = det_pros
        data["executive_summary"] = f"{INSUFFICIENT_SUMMARY} {data.get('executive_summary') or ''}".strip()
        data["voice_summary_script"] = (
            f"{fixed_message('insufficient', profile.language)} {data.get('voice_summary_script') or ''}".strip()
        )
    elif data.get("health_score") is None or data.get("overall_verdict") == "insufficient_data":
        logger.warning("LLM report has no usable score; returning rules-only report")
        return rules_only_report(rules_label)

    # Optional section: a malformed one is dropped rather than losing the whole report
    try:
        CompanyHealthIntelligence.model_validate(data.get("company_intelligence"))
    except ValidationError:
        data["company_intelligence"] = None

    try:
        return with_allergens(RiskReport(**data))
    except ValidationError as exc:
        # Log field names only: the full error text would include the user's health report
        fields = [".".join(map(str, e["loc"])) for e in exc.errors()]
        logger.warning("LLM report failed validation (%s); returning rules-only report", ", ".join(fields))
        return rules_only_report(rules_label)
