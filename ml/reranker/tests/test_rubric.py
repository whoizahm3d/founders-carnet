"""Offline tests for ml.reranker.rubric."""

from ml.reranker.rubric import RUBRIC_VERSION, get_rubric_text


def test_rubric_version_and_key_phrases():
    assert RUBRIC_VERSION == "v2"

    mentor_text = get_rubric_text("mentor")
    investor_text = get_rubric_text("investor")
    talent_text = get_rubric_text("talent")

    for text in (mentor_text, investor_text):
        assert "same_city == 0" in text
        assert "is_registered == false" in text
        assert "none or early (capped at 2)" in text
        assert "500,000 to 5,000,000" in text
        assert "50,000,000 to 500,000,000" in text
        assert "No sector match AND no shared skills means grade 0" in text
        assert "Investor ticket not fitting caps the grade at 1." in text

    assert "25,000 to 60,000" in talent_text
    assert "400,000 to 800,000" in talent_text
    assert "has_github and more than 2 years_experience" in talent_text
    assert "team_size 1 to 3" in talent_text
    assert "Salary overlap no caps the grade at 1." in talent_text
    assert "Grade 3 needs grade 2 plus sector match." in talent_text

    for text in (mentor_text, investor_text, talent_text):
        assert "Pre-computed facts" in text
        assert "100,000 to 1,000,000" in text
        assert "abstain" not in text.lower()
        assert "\u2014" not in text
        assert "\u2013" not in text
