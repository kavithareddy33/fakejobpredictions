from fastapi import FastAPI, UploadFile, File
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
import pytesseract
import joblib
import io
import re
import shutil

app = FastAPI(
    title="Fake Job Posting Detection API",
    description="ML-powered fake job posting detection system",
    version="2.1.0"
)

MODEL_PATH = "models/fake_job_model.pkl"

model = joblib.load(MODEL_PATH)

pytesseract.pytesseract.tesseract_cmd = (
    shutil.which("tesseract")
    or r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


class JobPosting(BaseModel):
    title: str = ""
    company_profile: str = ""
    description: str = ""
    requirements: str = ""
    benefits: str = ""
    location: str = ""
    employment_type: str = ""
    required_experience: str = ""
    required_education: str = ""
    industry: str = ""
    function: str = ""
    telecommuting: int = 0
    has_company_logo: int = 0
    has_questions: int = 0


def clean_text(text):
    text = text.replace("\x0c", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n[ \t]+", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


def preprocess_image(image):

    image = image.convert("RGB")

    width, height = image.size

    if width < 1800:
        scale = 3
    else:
        scale = 2

    image = image.resize(
        (width * scale, height * scale)
    )

    gray = ImageOps.grayscale(image)

    gray = ImageEnhance.Contrast(gray).enhance(1.8)

    gray = ImageEnhance.Sharpness(gray).enhance(2.0)

    gray = gray.filter(
        ImageFilter.SHARPEN
    )

    return gray


def extract_text_from_image(image):

    processed_image = preprocess_image(image)

    texts = []

    configurations = [
        "--oem 3 --psm 6",
        "--oem 3 --psm 3",
        "--oem 3 --psm 11"
    ]

    for config in configurations:

        try:

            text = pytesseract.image_to_string(
                processed_image,
                config=config
            )

            if text and text.strip():
                texts.append(text)

        except Exception:
            pass

    if not texts:
        return ""

    best_text = max(
        texts,
        key=lambda text:
        len(re.findall(r"\b\w+\b", text))
    )

    return clean_text(best_text)


def calculate_text_statistics(text):

    words = re.findall(
        r"\b[\w'-]+\b",
        text
    )

    sentences = re.split(
        r"[.!?]+",
        text
    )

    sentences = [
        sentence.strip()
        for sentence in sentences
        if sentence.strip()
    ]

    return {
        "word_count": len(words),
        "character_count": len(text),
        "sentence_count": len(sentences),
        "line_count": len(text.splitlines())
    }


def calculate_risk(prediction, confidence):

    if prediction == 1:

        if confidence >= 0.80:

            return {
                "level": "High Risk",
                "description": (
                    "The machine learning model classified "
                    "this posting as potentially fraudulent "
                    "with high confidence."
                )
            }

        elif confidence >= 0.60:

            return {
                "level": "Medium Risk",
                "description": (
                    "The machine learning model detected "
                    "patterns associated with a potentially "
                    "fraudulent posting, but the confidence "
                    "is moderate."
                )
            }

        else:

            return {
                "level": "Review Required",
                "description": (
                    "The model detected some patterns "
                    "associated with a potentially fraudulent "
                    "posting, but the prediction has low confidence."
                )
            }

    else:

        if confidence >= 0.80:

            return {
                "level": "Low Risk",
                "description": (
                    "The machine learning model classified "
                    "this posting as likely legitimate with "
                    "high confidence."
                )
            }

        elif confidence >= 0.60:

            return {
                "level": "Moderate Risk",
                "description": (
                    "The posting was classified as likely "
                    "legitimate, but the prediction has "
                    "moderate confidence."
                )
            }

        else:

            return {
                "level": "Review Required",
                "description": (
                    "The model classified the posting as "
                    "likely legitimate, but the prediction "
                    "has low confidence and should be reviewed."
                )
            }


def generate_explanation(
    prediction,
    confidence,
    statistics
):

    explanations = []

    if prediction == 1:

        explanations.append(
            "The machine learning model classified the "
            "job posting as potentially fraudulent."
        )

    else:

        explanations.append(
            "The machine learning model classified the "
            "job posting as likely legitimate."
        )

    if confidence >= 0.80:

        explanations.append(
            "The model has high confidence in this prediction."
        )

    elif confidence >= 0.60:

        explanations.append(
            "The model has moderate confidence in this prediction."
        )

    else:

        explanations.append(
            "The model has lower confidence, so manual "
            "verification is recommended."
        )

    explanations.append(
        f"The OCR system extracted approximately "
        f"{statistics['word_count']} words from the image."
    )

    explanations.append(
        "The extracted text was processed using the "
        "trained TF-IDF and Logistic Regression model."
    )

    return explanations


def predict_text(job_text):

    job_text = clean_text(job_text)

    if not job_text:

        return {
            "error": "No job-posting text was provided."
        }

    prediction = model.predict(
        [job_text]
    )[0]

    probabilities = model.predict_proba(
        [job_text]
    )[0]

    confidence = float(
        max(probabilities)
    )

    prediction = int(prediction)

    if prediction == 1:
        result = "Fake"
    else:
        result = "Real"

    statistics = calculate_text_statistics(
        job_text
    )

    risk = calculate_risk(
        prediction,
        confidence
    )

    explanation = generate_explanation(
        prediction,
        confidence,
        statistics
    )

    return {
        "prediction": prediction,
        "result": result,
        "confidence": confidence,
        "statistics": statistics,
        "analysis": {
            "risk_level": risk["level"],
            "risk_description": risk["description"],
            "explanation": explanation
        }
    }


@app.get("/")
def home():

    return FileResponse(
        "app/static/index.html"
    )


@app.post("/predict")
def predict(job: JobPosting):

    job_text = " ".join([
        job.title,
        job.company_profile,
        job.description,
        job.requirements,
        job.benefits,
        job.location,
        job.employment_type,
        job.required_experience,
        job.required_education,
        job.industry,
        job.function
    ])

    return predict_text(
        job_text
    )


@app.post("/predict-image")
async def predict_image(
    file: UploadFile = File(...)
):

    allowed_types = [
        "image/jpeg",
        "image/png",
        "image/jpg",
        "image/webp"
    ]

    if file.content_type not in allowed_types:

        return {
            "error": (
                "Please upload a JPG, JPEG, PNG, "
                "or WEBP image."
            )
        }

    contents = await file.read()

    if not contents:

        return {
            "error": "The uploaded image is empty."
        }

    try:

        image = Image.open(
            io.BytesIO(contents)
        )

        extracted_text = extract_text_from_image(
            image
        )

        if not extracted_text:

            return {
                "error": (
                    "No readable text was detected. "
                    "Please upload a clearer job-posting image."
                )
            }

        result = predict_text(
            extracted_text
        )

        if "error" in result:

            return result

        return {
            "success": True,
            "extracted_text": extracted_text,
            "prediction": result["prediction"],
            "result": result["result"],
            "confidence": result["confidence"],
            "statistics": result["statistics"],
            "analysis": result["analysis"]
        }

    except Exception as e:

        return {
            "error": (
                f"Image processing failed: {str(e)}"
            )
        }


app.mount(
    "/",
    StaticFiles(
        directory="app/static",
        html=True
    ),
    name="static"
)