from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

# Training samples: (text, feedback_type, sentiment, complaint_category, severity)
_TRAINING_DATA = [
    # Positive Feedback
    ("Amazing coffee and friendly staff, will definitely come back!", "Positive Feedback", "Positive", None, None),
    ("Great quality products at reasonable prices. Loved the experience.", "Positive Feedback", "Positive", None, None),
    ("Fast delivery and neat packaging. Everything arrived fresh.", "Positive Feedback", "Positive", None, None),
    ("Best bakery in town! Fresh bread and warm service.", "Positive Feedback", "Positive", None, None),
    ("Very clean shop and helpful employees. Highly recommend.", "Positive Feedback", "Positive", None, None),
    ("Excellent haircut and relaxing atmosphere.", "Positive Feedback", "Positive", None, None),
    ("Good value for money, quick checkout.", "Positive Feedback", "Positive", None, None),
    ("Super satisfied with my purchase, works great.", "Positive Feedback", "Positive", None, None),
    ("Love the ambiance and pastries here.", "Positive Feedback", "Positive", None, None),
    ("Polite staff and great customer care.", "Positive Feedback", "Positive", None, None),

    # Suggestions
    ("It would be great if you stayed open until 10pm on weekends.", "Suggestions", "Neutral", None, None),
    ("Please add more vegan and sugar-free options to the menu.", "Suggestions", "Neutral", None, None),
    ("You should accept mobile wallet payments like JazzCash or Easypaisa.", "Suggestions", "Neutral", None, None),
    ("Could you add online ordering on your website?", "Suggestions", "Neutral", None, None),
    ("A loyalty card for regular customers would be nice.", "Suggestions", "Neutral", None, None),
    ("More seating near the window would improve the cafe.", "Suggestions", "Neutral", None, None),
    ("Consider offering smaller portion sizes for kids.", "Suggestions", "Neutral", None, None),
    ("It would help if prices were clearly labeled on shelves.", "Suggestions", "Neutral", None, None),

    # Negative Feedback
    ("Not impressed with the selection today, expected better.", "Negative Feedback", "Negative", "Product availability", "Low"),
    ("The place was a bit too noisy and crowded.", "Negative Feedback", "Negative", "Poor customer service", "Low"),
    ("Coffee was lukewarm and took a while.", "Negative Feedback", "Negative", "Product quality", "Low"),
    ("Slightly overpriced for the portion size.", "Negative Feedback", "Negative", "Pricing issues", "Low"),
    ("Items were out of stock again when I visited.", "Negative Feedback", "Negative", "Product availability", "Low"),
    ("The queue was slow and unorganized.", "Negative Feedback", "Negative", "Poor customer service", "Low"),

    # Complaints - Business
    ("The food was stale and tasted terrible. Completely inedible.", "Complaints", "Negative", "Product quality", "Critical"),
    ("Found mold on the bread I bought today. Health hazard!", "Complaints", "Negative", "Product quality", "Critical"),
    ("Product broke on the first day, defective quality.", "Complaints", "Negative", "Product quality", "High"),
    ("You overcharged me on the bill and refused to fix the price.", "Complaints", "Negative", "Billing problems", "High"),
    ("Charged twice on my card for the same order, need refund immediately.", "Complaints", "Negative", "Billing problems", "Critical"),
    ("Receipt had wrong items and extra tax added.", "Complaints", "Negative", "Billing problems", "High"),
    ("Prices are way too high compared to what was advertised.", "Complaints", "Negative", "Pricing issues", "High"),
    ("Hidden charges added at checkout without telling me.", "Complaints", "Negative", "Pricing issues", "High"),
    ("Half the items listed on the menu were unavailable.", "Complaints", "Negative", "Product availability", "Low"),
    ("Ordered online because it showed in stock, then told it is unavailable.", "Complaints", "Negative", "Product availability", "High"),

    # Complaints - Logistics
    ("My delivery arrived two hours late and the food was cold.", "Complaints", "Negative", "Late deliveries", "High"),
    ("Delivery was delayed by 3 days with zero updates.", "Complaints", "Negative", "Delivery delays", "High"),
    ("Two items were missing from my order when it arrived.", "Complaints", "Negative", "Missing orders", "High"),
    ("Never received my order at all even though it shows delivered.", "Complaints", "Negative", "Missing orders", "Critical"),
    ("The box was crushed and liquid spilled everywhere due to bad packaging.", "Complaints", "Negative", "Packaging problems", "High"),
    ("Packaging was torn open and items were damaged.", "Complaints", "Negative", "Packaging problems", "High"),
    ("Driver arrived very late without calling.", "Complaints", "Negative", "Late deliveries", "Low"),
    ("Shipping delay ruined the gift for my event.", "Complaints", "Negative", "Delivery delays", "High"),

    # Complaints - Behavior
    ("The cashier was extremely rude and yelled at me in front of customers.", "Complaints", "Negative", "Rude staff behavior", "Critical"),
    ("Staff member insulted me and refused to help.", "Complaints", "Negative", "Rude staff behavior", "Critical"),
    ("Terrible customer service, nobody bothered to assist us for 20 minutes.", "Complaints", "Negative", "Poor customer service", "High"),
    ("Manager was dismissive and unprofessional when I raised an issue.", "Complaints", "Negative", "Unprofessional communication", "High"),
    ("Staff ignored my calls and gave unprofessional replies on WhatsApp.", "Complaints", "Negative", "Unprofessional communication", "High"),
    ("The waiter had a bad attitude and rolled his eyes at our table.", "Complaints", "Negative", "Staff attitude", "High"),
    ("Employee seemed annoyed and had a poor attitude at the counter.", "Complaints", "Negative", "Staff attitude", "Low"),
]

_SEVERITY_REASONS = {
    "Low": "Minor operational or convenience issue that can be addressed during routine review.",
    "High": "Significant customer dissatisfaction or service failure impacting business reputation.",
    "Critical": "Severe issue (safety, billing error, missing order, or abusive behavior) requiring immediate attention.",
}


def _build_pipeline(texts: list[str], labels: list[str]) -> Pipeline:
    pipe = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words="english")),
        ("clf", LogisticRegression(max_iter=500, class_weight="balanced")),
    ])
    pipe.fit(texts, labels)
    return pipe


class FeedbackClassifierSuite:
    def __init__(self):
        all_texts = [t for t, *_ in _TRAINING_DATA]
        self.type_model = _build_pipeline(all_texts, [ft for _, ft, *_ in _TRAINING_DATA])
        self.sentiment_model = _build_pipeline(all_texts, [s for _, _, s, *_ in _TRAINING_DATA])

        comp_rows = [row for row in _TRAINING_DATA if row[3] is not None]
        comp_texts = [t for t, *_ in comp_rows]
        self.category_model = _build_pipeline(comp_texts, [c for _, _, _, c, _ in comp_rows])
        self.severity_model = _build_pipeline(comp_texts, [sev for _, _, _, _, sev in comp_rows])

    def classify(self, text: str, rating: int) -> dict:
        feedback_type = str(self.type_model.predict([text])[0])
        sentiment = str(self.sentiment_model.predict([text])[0])

        # Rating guardrail: 1-2 stars with positive-looking short text shouldn't be labeled Positive Feedback
        if rating <= 2 and feedback_type == "Positive Feedback":
            feedback_type = "Complaints" if rating == 1 else "Negative Feedback"
            sentiment = "Negative"
        elif rating >= 4 and feedback_type == "Negative Feedback":
            feedback_type = "Positive Feedback"
            sentiment = "Positive"

        complaint_category = None
        severity = None
        severity_reason = None

        if feedback_type in ("Complaints", "Negative Feedback"):
            complaint_category = str(self.category_model.predict([text])[0])
            severity = str(self.severity_model.predict([text])[0])
            if rating == 1 and severity == "Low":
                severity = "High"
            severity_reason = _SEVERITY_REASONS[severity]

        return {
            "feedback_type": feedback_type,
            "sentiment": sentiment,
            "complaint_category": complaint_category,
            "severity": severity,
            "severity_reason": severity_reason,
        }


_suite: FeedbackClassifierSuite | None = None


def classify_feedback(text: str, rating: int) -> dict:
    # shortcut: trained in-memory on seed dataset (~50ms); upgrade to persisted model trained on real DB reviews once >500 samples exist
    global _suite
    if _suite is None:
        _suite = FeedbackClassifierSuite()
    return _suite.classify(text, rating)
