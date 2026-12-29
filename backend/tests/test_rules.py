import json
import re
import unittest
from datetime import date
from pathlib import Path

from app.schemas import NutritionFacts, ProductData, UserProfile
from app.services.allergens import match_allergens
from app.services.rule_engine import (
    ADDITIVE_NAMES,
    KNOWN_ADDITIVES,
    Assessment,
    assess_product,
    nutrition_per_100,
)
from tests.common import FULL_NUTRITION

TODAY = date(2026, 12, 28)
NO_GOALS = {"goals": ["general_wellness"]}


def assess(text: str, nutrition: dict | None = None, profile: dict | None = None, **fields) -> Assessment:
    product = ProductData(
        source="sarvam_vision", ingredients_text=text, nutrition=NutritionFacts(**(nutrition or {})), **fields
    )
    return assess_product(product, UserProfile(**{**NO_GOALS, **(profile or {})}), TODAY)


class TestRules(unittest.TestCase):
    def test_additive_codes_ignore_weights_but_keep_real_lists(self) -> None:
        for text in (
            "Oats (500 g), Almonds (150 g)", "Per serve 150 ml, whole 500 g", "Vitamin E 500 mg",
            "Caffeine-free drink (8.1 mg/100 g)", "Nuts (150g, 330 ml)",
        ):
            self.assertEqual(self._codes(text), set(), text)
        self.assertEqual(self._codes("Emulsifiers (Soy Lecithin, 476)"), {"INS 322", "INS 476"})
        self.assertEqual(self._codes("Colours (122,110, 133&102)"), {"INS 122", "INS 110", "INS 133", "INS 102"})
        self.assertEqual(self._codes("Raising agents [503(ii), 500 ii]"), {"INS 503", "INS 500"})
        self.assertEqual(self._codes("RAISING AGENTS (503&5000TH 100ISED SALT AND EMULSIFIERS (322,471)"), {"INS 503", "INS 322", "INS 471"})
        self.assertEqual(self._codes("Colour (150 d), E-330, INS 412"), {"INS 150c/150d", "INS 330", "INS 412"})

    def test_allergen_synonyms(self) -> None:
        for sensitivity, text in (
            ("peanut", "Groundnut, salt"), ("Peanuts", "roasted ground nut"), ("groundnut", "peanut butter"),
            ("peanut allergy", "moongphali"), ("peanut", "May contain nuts"), ("nuts", "Kaju"), ("nuts", "Groundnut"),
            ("dairy", "Paneer"), ("milk", "Ghee"), ("lactose intolerant", "whey powder"), ("milk", "Milk Solids"),
            ("gluten", "Maida"), ("gluten", "barley malt extract"), ("wheat", "Suji"), ("soy", "Emulsifier (INS 322 from Soya)"),
            ("eggs", "egg albumen"), ("shellfish", "prawn powder"), ("sesame", "Til"), ("मूंगफली", "Groundnut"),
            ("cashews", "Cashew Bits (6%)"), ("mustard", "Mustard, Celery"),
            ("peanut", "Contains no peanuts. Made in a facility that also handles peanuts"),
        ):
            self.assertTrue(self._allergens(sensitivity, text), (sensitivity, text))
        for sensitivity, text in (
            ("peanut", "Cashew nuts, coconut, nutmeg"), ("milk", "Coconut milk, cocoa butter"), ("gluten", "Buckwheat, maltodextrin"),
            ("egg", "Eggless, eggplant"), ("fish", "Salt"), ("peanut", "Free from peanuts"), ("milk", "Cream of tartar"),
            ("palm oil", "Palm oil"),  # a preference, handled by the ingredient rules
        ):
            self.assertEqual(self._allergens(sensitivity, text), [], (sensitivity, text))

    def test_allergen_advice_outside_ingredients_is_read(self) -> None:
        self.assertEqual(self._allergens("peanut", "Sugar", raw_ocr_text="Allergen advice: may contain Peanut"), ["peanut"])
        self.assertEqual(self._allergens("milk", "Sugar", allergen_statement="May contain: milk"), ["milk"])

    def _allergens(self, sensitivity: str, text: str, **fields: str) -> list[str]:
        product = ProductData(source="sarvam_vision", product_name="x", ingredients_text=text, **fields)
        return [m.found_term for m in match_allergens(product, UserProfile(sensitivities=[sensitivity]))[0]]

    def _codes(self, text: str) -> set[str]:
        product = ProductData(source="sarvam_vision", ingredients_text=text)
        flags = assess_product(product, UserProfile()).additives
        return {(f.code or "").split(" / ")[0] for f in flags}

    def test_verdict_follows_score(self) -> None:
        clean = assess("Oats", FULL_NUTRITION)
        self.assertEqual((clean.score, clean.verdict), (95, "safe"))
        azo = assess("Oats, Colour (102)", FULL_NUTRITION)
        self.assertEqual((azo.score, azo.verdict), (83, "safe"))
        snack = assess("Palmolein, Maltodextrin, Colour (102)", {**FULL_NUTRITION, "sodium_mg": 900})
        self.assertEqual((snack.score, snack.verdict), (53, "avoid_regularly"))
        junk = assess("Palmolein, Maltodextrin, Colour (102, 110)", {**FULL_NUTRITION, "sugars_g": 30, "sodium_mg": 900})
        self.assertEqual((junk.score, junk.verdict), (23, "high_risk"))

    def test_incomplete_label_has_no_score(self) -> None:
        for text, nutrition in (("", FULL_NUTRITION), ("Oats", {}), ("Oats", {"sugars_g": 1, "fat_g": 1, "protein_g": 1})):
            result = assess(text, nutrition)
            self.assertEqual((result.score, result.verdict), (None, "insufficient_data"))
            self.assertNotIn("No flagged", " ".join(result.pros))

    def test_allergen_and_expiry_override_a_good_score(self) -> None:
        allergen = assess("Oats, Groundnut", FULL_NUTRITION, {"sensitivities": ["peanut", "egg"]})
        self.assertEqual((allergen.score, allergen.verdict, allergen.not_found), (20, "high_risk", ["egg"]))
        unread = assess("Groundnut", {}, {"sensitivities": ["peanut"]})
        self.assertEqual((unread.score, unread.verdict), (None, "high_risk"))
        for printed in ("01/12/2026", "2026-12-01", "1 Dec 2026", "01-12-26", "11/2026", "NOV 2026", "Nov-26"):
            expired = assess("Oats", FULL_NUTRITION, expiry_date=printed)
            self.assertEqual((expired.score, expired.verdict), (20, "high_risk"), printed)
        # A month-only date lasts to the end of that month
        self.assertEqual(assess("Oats", FULL_NUTRITION, expiry_date="12/2026").origin.days_remaining, 3)

    def test_per_serving_panels_are_scaled(self) -> None:
        serving = {"basis": "per_serving", "sodium_mg": 589, "energy_kcal": 36, "sugars_g": 1.9, "fat_g": 0.3}
        soup = assess("Starch", {**serving, "serving_size": "11 g"})
        self.assertEqual(soup.nutrition.sodium_mg, 5354.55)
        self.assertTrue(any(w.startswith("High salt") for w in soup.warnings))
        unknown = assess("Starch", {**serving, "serving_size": "1 cup"})
        self.assertEqual(unknown.verdict, "insufficient_data")
        drink = nutrition_per_100(NutritionFacts(basis="per_serving", serving_size="250 ml", sugars_g=26.5))
        self.assertEqual((drink.basis, drink.sugars_g), ("per_100ml", 10.6))

    def test_drinks_use_stricter_limits(self) -> None:
        panel = {**FULL_NUTRITION, "sugars_g": 12, "saturated_fat_g": 3, "sodium_mg": 350}
        self.assertEqual(len(assess("Water", {**panel, "basis": "per_100ml"}).warnings), 3)
        self.assertEqual(len(assess("Flour", panel).warnings), 1)

    def test_natural_sugar_is_not_penalised_but_juice_is(self) -> None:
        panel = {**FULL_NUTRITION, "sugars_g": 5.1, "added_sugars_g": 0, "basis": "per_100ml"}
        self.assertEqual(assess("Milk solids", panel).warnings, [])
        self.assertEqual(len(assess("Apple juice", panel).warnings), 1)

    def test_goals_and_preferences_are_kept_apart(self) -> None:
        panel = {**FULL_NUTRITION, "sugars_g": 15}
        profile = {"goals": ["diabetes_metabolic", "gut_preservative_sensitive"], "sensitivities": ["palm oil", "jaggery"]}
        result = assess("Palmolein, Preservative (211)", panel, profile)
        self.assertEqual(len(result.personal_warnings), 3)
        self.assertFalse(any("goal" in w or "You listed" in w for w in result.warnings))
        self.assertEqual(result.not_found, ["jaggery"])

    def test_health_conditions_and_age_add_their_own_warnings(self) -> None:
        panel = {**FULL_NUTRITION, "sodium_mg": 320, "saturated_fat_g": 3, "sugars_g": 12, "energy_kcal": 480}
        text = "Wheat, sugar, colour (INS 102), stabiliser (INS 451), caffeine"
        self.assertEqual(assess(text, panel).personal_warnings, [])
        for profile, words in (
            ({"goals": ["high_blood_pressure"]}, ["Salt"]),
            ({"goals": ["heart_cholesterol"]}, ["Salt", "Saturated fat"]),
            ({"goals": ["kidney_disease"]}, ["Salt", "phosphates"]),
            ({"goals": ["weight_loss"]}, ["480 kcal"]),
            ({"goals": ["pregnancy"]}, ["caffeine"]),
            ({"age_group": "child"}, ["colours", "Sugar", "caffeine"]),
            ({"age_group": "teen"}, ["caffeine"]),
            ({"age_group": "adult"}, []),
            ({"age_group": "senior"}, ["Salt"]),
        ):
            with self.subTest(profile):
                found = assess(text, panel, profile).personal_warnings
                self.assertEqual(len(found), len(words), found)
                for word, warning in zip(words, found, strict=True):
                    self.assertIn(word, warning)
        everything = {"goals": ["high_blood_pressure", "heart_cholesterol", "kidney_disease", "weight_loss", "pregnancy"], "age_group": "child"}
        low = {**FULL_NUTRITION, "sodium_mg": 20, "saturated_fat_g": 0.2, "sugars_g": 2, "energy_kcal": 90}
        self.assertEqual(assess("Oats, caffeine free", low, everything).personal_warnings, [])

    def test_negated_ingredients_are_not_flagged(self) -> None:
        profile = {"sensitivities": ["sugar", "msg", "palm oil"]}
        claims = "Non-hydrogenated oil, no added sugar, caffeine free, no palm oil, no MSG, free from aspartame"
        result = assess(claims, None, profile)
        self.assertEqual([*result.additives, *result.warnings, *result.personal_warnings], [])
        # A claim on the front must not hide the real ingredient later in the text
        self.assertTrue(assess("No palm oil claim. Ingredients: palm oil", None, profile).personal_warnings)
        self.assertTrue(assess("No preservatives, sugar, salt", None, profile).personal_warnings)

    def test_named_and_unknown_additives(self) -> None:
        names = {f.name for f in assess("Titanium Dioxide, Carrageenan, Lactic Acid Bacteria, Cochineal Red A").additives}
        self.assertEqual(names, {"Titanium Dioxide", "Carrageenan"})
        unknown = assess("Stabiliser (INS 999), Something (888)", FULL_NUTRITION)
        self.assertEqual([(f.code, f.risk_level) for f in unknown.additives], [("INS 999", "unrated")])
        self.assertEqual(unknown.score, 95)

    def test_misread_codes_are_reported_not_named(self) -> None:
        result = assess("Natural Colour (504), Acidity Regulator (370), Colour (INS 102), Thickeners (415 & 412)")
        codes = " ".join(a.code or "" for a in result.additives)
        self.assertEqual([c in codes for c in ("504", "370", "102", "415", "412")], [False, False, True, True, True])
        self.assertEqual(sum("does not fit" in w for w in result.warnings), 2)

    def test_impossible_nutrition_is_dropped(self) -> None:
        facts = NutritionFacts(sodium_mg=49_900, fat_g=101, protein_g=13)
        self.assertEqual((facts.sodium_mg, facts.fat_g, facts.protein_g), (None, None, 13))
        self.assertEqual(NutritionFacts(basis="per_serving", carbohydrates_g=150).carbohydrates_g, 150)
        mixed_up = NutritionFacts(energy_kcal=26, carbohydrates_g=15.9, protein_g=57.3, fat_g=1.3, sugars_g=0)
        self.assertIsNone(mixed_up.sugars_g)
        cola = NutritionFacts(basis="per_100ml", energy_kcal=44, carbohydrates_g=10.9, protein_g=0, fat_g=0)
        self.assertEqual(cola.energy_kcal, 44)

    def test_additive_data_is_complete(self) -> None:
        for number, info in KNOWN_ADDITIVES.items():
            self.assertRegex(number, r"^\d{3,4}$")
            self.assertIn(info["risk"], ("low", "moderate", "high"))
            for field in ("name", "code", "role", "why_used", "effect", "source"):
                self.assertTrue(info[field].strip(), (number, field))
        for pattern, number in ADDITIVE_NAMES:
            re.compile(pattern)
            self.assertIn(number, KNOWN_ADDITIVES)

    def test_origin_names_only_confirmed_licence_regions(self) -> None:
        self.assertIn("Karnataka", assess("x", fssai_license="11222999000012").origin.fssai_license_decoded)
        self.assertIn("State code 33", assess("x", fssai_license="13322999000012").origin.fssai_license_decoded)

    def test_mcp_server_uses_the_same_scorer(self) -> None:
        from mcp_server import _check_food_rules_impl

        reply = _check_food_rules_impl("x", "Oats, Colour (102)", FULL_NUTRITION)
        self.assertEqual(reply["health_score"], assess("Oats, Colour (102)", FULL_NUTRITION).score)
        json.dumps(reply)

    def test_every_real_pack_is_judged_correctly(self) -> None:
        import asyncio
        import contextlib
        import io

        from eval.evaluate import check_gate, evaluate

        dataset = Path(__file__).resolve().parents[1] / "eval" / "real_packs_eval.json"
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertTrue(check_gate(asyncio.run(evaluate(dataset, offline=True)), 0.9))


if __name__ == "__main__":
    unittest.main()
