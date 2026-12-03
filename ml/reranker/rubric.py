"""Exact v2 grading rubric for the offline re-ranker study."""

from ml.reranker.config import RUBRIC_VERSION
from ml.reranker.schemas import CandidateType

PRECOMPUTED_FACTS_INSTRUCTION = (
    "Cite the Pre-computed facts block in your reason and never contradict those facts."
)

TRACTION_LEVELS_TEXT = """Traction levels (monthly, PKR):
- none: no revenue (monthly_revenue is null or 0) and 0 customers.
- early: 1 to 49 customers or revenue under 100,000.
- moderate: 50 to 499 customers or revenue 100,000 to 1,000,000.
- strong: 500 or more customers or revenue 1,000,000 or more.
If the customer count and monthly revenue signals fall in different levels, use the higher level."""

INVESTOR_TICKET_TEXT = """Typical investor ticket by stage (PKR):
- idea: 500,000 to 5,000,000
- mvp: 2,000,000 to 20,000,000
- growth: 10,000,000 to 100,000,000
- scaling: 50,000,000 to 500,000,000"""

SALARY_BANDS_TEXT = """Salary bands (PKR per month):
- intern: 25,000 to 60,000
- junior: 80,000 to 200,000
- mid: 200,000 to 400,000
- senior: 400,000 to 800,000"""

MENTOR_INVESTOR_RUBRIC_TEXT = """Mentor and investor (integers 0 to 3):
- 3: sector fits, stage is in the candidate stages, and ticket overlaps (investor) or skills overlap (mentor); traction fits the candidate stage.
- 2: two or three key criteria fit, with one weak or partial.
- 1: one criterion fits, or adjacent sector only.
- 0: sector and stage both miss, or ticket or skills clearly do not fit.

Mandatory boundary rules (v2) for mentor and investor:
- No sector match AND no shared skills means grade 0, even if stage matches or the city is the same.
- No sector match but at least 1 shared skill means at most 1.
- Grade 2 needs sector match plus (stage match or at least 1 shared skill).
- Grade 3 needs sector match, stage match, and at least 1 shared skill (investor also needs ticket fits).
- Investor ticket not fitting caps the grade at 1.
- A different city never moves a pair across the 0 and 1 line and lowers a 3 to a 2 at most.

Modifiers for mentor and investor:
- A different city (same_city == 0) lowers the grade by 1 (minimum 0) and never forces 0.
- For growth and scaling startups, is_registered == false lowers the grade by 1 (minimum 0).
- An investor focused on growth or scaling cannot give a 3 to a startup with traction level none or early (capped at 2)."""

TALENT_RUBRIC_TEXT = """Talent (integers 0 to 3):
- 3: at least half of the needed startup skills match, sector fits, availability is open, salary bands overlap, and work mode is compatible.
- 2: skills match partly, or one of salary, work mode, or sector is off.
- 1: only one criterion fits.
- 0: no skill overlap, or salary bands do not overlap and work mode clashes.

Mandatory boundary rules (v2) for talent:
- No shared skills AND no sector match means grade 0.
- Salary overlap no caps the grade at 1.
- Grade 2 needs shared skills, salary overlap yes, and work mode not clash.
- Grade 3 needs grade 2 plus sector match.

Modifiers for talent:
- A city mismatch (same_city == 0) with hybrid on either side lowers the grade by 1 (minimum 0).
- has_github and more than 2 years_experience can lift a 2 to a 3 only if skills already match strongly.
- is_registered == false lowers the grade by 1 (minimum 0) for full_time roles only.
- A startup with team_size 1 to 3 cannot get a 3 for a senior salary band unless offered salary overlaps the talent expected salary (capped at 2)."""


def get_rubric_text(candidate_type: CandidateType) -> str:
    """Return the exact v2 rubric text for the given candidate type."""
    if candidate_type in ("mentor", "investor"):
        return f"{PRECOMPUTED_FACTS_INSTRUCTION}\n\n{TRACTION_LEVELS_TEXT}\n\n{INVESTOR_TICKET_TEXT}\n\n{MENTOR_INVESTOR_RUBRIC_TEXT}"
    if candidate_type == "talent":
        return f"{PRECOMPUTED_FACTS_INSTRUCTION}\n\n{TRACTION_LEVELS_TEXT}\n\n{SALARY_BANDS_TEXT}\n\n{TALENT_RUBRIC_TEXT}"
    raise ValueError(f"Unsupported candidate_type: {candidate_type}")


__all__ = [
    "INVESTOR_TICKET_TEXT",
    "MENTOR_INVESTOR_RUBRIC_TEXT",
    "PRECOMPUTED_FACTS_INSTRUCTION",
    "RUBRIC_VERSION",
    "SALARY_BANDS_TEXT",
    "TALENT_RUBRIC_TEXT",
    "TRACTION_LEVELS_TEXT",
    "get_rubric_text",
]
