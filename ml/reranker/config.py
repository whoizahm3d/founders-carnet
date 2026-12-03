"""Configuration constants for the offline re-ranker study."""

from pathlib import Path

SEED = 42
RUBRIC_VERSION = "v2"

RERANKER_ROOT = Path(__file__).resolve().parent
DATA_DIR = RERANKER_ROOT / "data"
ARTIFACTS_DIR = RERANKER_ROOT / "artifacts"

NUM_STARTUPS = 200
NUM_MENTORS = 40
NUM_INVESTORS = 40
NUM_TALENT = 60

PAIRS_PER_TYPE_MIN = 12
PAIRS_PER_TYPE_MAX = 15

SPLIT_RATIOS = {
    "train": 0.70,
    "validation": 0.15,
    "test": 0.15,
}

CITIES = (
    "Lahore",
    "Karachi",
    "Islamabad",
    "Rawalpindi",
    "Faisalabad",
    "Peshawar",
    "Multan",
)

SECTORS = (
    "Fintech",
    "Edtech",
    "Healthtech",
    "B2B SaaS",
    "AI/ML",
    "E-commerce",
    "Agritech",
    "Climate tech",
    "Supply chain",
)

STAGES = ("idea", "mvp", "growth", "scaling")
AVAILABILITIES = ("open", "limited", "closed")
WORK_MODES = ("onsite", "hybrid", "remote")
EMPLOYMENT_TYPES = ("full_time", "part_time", "internship")

SKILLS_BY_SECTOR: dict[str, tuple[str, ...]] = {
    "Fintech": (
        "payments",
        "accounting",
        "python",
        "postgresql",
        "risk analytics",
        "compliance",
    ),
    "Edtech": (
        "curriculum design",
        "react",
        "python",
        "video streaming",
        "mobile",
        "growth",
    ),
    "Healthtech": (
        "clinic operations",
        "python",
        "hl7",
        "react",
        "data privacy",
        "product ops",
    ),
    "B2B SaaS": (
        "python",
        "react",
        "postgresql",
        "api design",
        "enterprise sales",
        "product ops",
    ),
    "AI/ML": (
        "python",
        "pytorch",
        "nlp",
        "data engineering",
        "fastapi",
        "mlops",
    ),
    "E-commerce": (
        "digital commerce",
        "payments",
        "react",
        "inventory",
        "growth",
        "logistics",
    ),
    "Agritech": (
        "supply chain",
        "iot",
        "python",
        "field operations",
        "gis",
        "mobile",
    ),
    "Climate tech": (
        "energy",
        "iot",
        "python",
        "data analytics",
        "hardware",
        "operations",
    ),
    "Supply chain": (
        "logistics",
        "operations",
        "inventory",
        "python",
        "routing",
        "postgresql",
    ),
}

INVESTOR_TICKET_BY_STAGE: dict[str, tuple[int, int]] = {
    "idea": (500_000, 5_000_000),
    "mvp": (2_000_000, 20_000_000),
    "growth": (10_000_000, 100_000_000),
    "scaling": (50_000_000, 500_000_000),
}

SALARY_BANDS: dict[str, tuple[int, int]] = {
    "intern": (25_000, 60_000),
    "junior": (80_000, 200_000),
    "mid": (200_000, 400_000),
    "senior": (400_000, 800_000),
}

FACTOR_KEYS = (
    "sector_fit",
    "stage_fit",
    "skill_overlap",
    "availability_fit",
    "ticket_fit",
)

DEFAULT_EMBEDDING_MODEL = "intfloat/multilingual-e5-base"
EMBEDDING_BATCH_SIZE = 32

MAX_BATCH_CANDIDATES = 10
DEFAULT_PRIMARY_MODEL = "gemini-3.1-flash-lite"
DEFAULT_SECOND_MODEL = "gemini-3.5-flash-lite"
DEFAULT_API_KEY_ENV = "GEMINI_API_KEY"
DEFAULT_MIN_DELAY_SECONDS = 1.0
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_MAX_RETRIES = 3

SECOND_LABELER_SAMPLE_RATE = 0.25
PILOT_PER_TYPE = 15
PILOT_KAPPA_THRESHOLD = 0.6
PILOT_WITHIN_ONE_THRESHOLD = 0.9
PILOT_MIN_GROUP_SIZE = 10
