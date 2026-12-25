const fileInput = document.getElementById("fileInput");
const uploadArea = document.getElementById("uploadArea");
const previewSection = document.getElementById("previewSection");
const imagePreview = document.getElementById("imagePreview");
const removeButton = document.getElementById("removeButton");
const analyzeButton = document.getElementById("analyzeButton");
const loadingCard = document.getElementById("loadingCard");
const resultSection = document.getElementById("resultSection");
const errorCard = document.getElementById("errorCard");
const errorMessage = document.getElementById("errorMessage");
const errorRetryButton = document.getElementById("errorRetryButton");
const newAnalysisButton = document.getElementById("newAnalysisButton");

let selectedFile = null;


/* ================================
   FILE SELECTION
================================ */

fileInput.addEventListener("change", function () {

    if (this.files.length > 0) {
        handleFile(this.files[0]);
    }

});


/* ================================
   DRAG AND DROP
================================ */

uploadArea.addEventListener("dragover", function (event) {

    event.preventDefault();

    uploadArea.classList.add("dragover");

});


uploadArea.addEventListener("dragleave", function () {

    uploadArea.classList.remove("dragover");

});


uploadArea.addEventListener("drop", function (event) {

    event.preventDefault();

    uploadArea.classList.remove("dragover");

    const files = event.dataTransfer.files;

    if (files.length > 0) {
        handleFile(files[0]);
    }

});


/* ================================
   HANDLE FILE
================================ */

function handleFile(file) {

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {

        showError(
            "Please upload a JPG, JPEG, PNG, or WEBP image."
        );

        return;
    }

    selectedFile = file;

    const reader = new FileReader();

    reader.onload = function (event) {

        imagePreview.src = event.target.result;

        previewSection.style.display = "block";

        uploadArea.style.display = "none";

        errorCard.style.display = "none";

        resultSection.style.display = "none";

    };

    reader.readAsDataURL(file);

}


/* ================================
   REMOVE IMAGE
================================ */

removeButton.addEventListener("click", resetPage);


/* ================================
   ANALYZE BUTTON
================================ */

analyzeButton.addEventListener(
    "click",
    analyzeJobPosting
);


/* ================================
   ANALYZE JOB POSTING
================================ */

async function analyzeJobPosting() {

    if (!selectedFile) {

        showError(
            "Please select a job-posting image first."
        );

        return;
    }

    previewSection.style.display = "none";

    errorCard.style.display = "none";

    resultSection.style.display = "none";

    loadingCard.style.display = "block";


    const formData = new FormData();

    formData.append(
        "file",
        selectedFile
    );


    try {

        const response = await fetch(
            "/predict-image",
            {
                method: "POST",
                body: formData
            }
        );


        const data = await response.json();


        loadingCard.style.display = "none";


        if (!response.ok || data.error) {

            showError(
                data.error ||
                "The server could not analyze this image."
            );

            return;
        }


        displayResults(data);

    }

    catch (error) {

        loadingCard.style.display = "none";

        showError(
            "Could not connect to the detection server. " +
            "Make sure FastAPI is running."
        );

    }

}


/* ================================
   DISPLAY RESULTS
================================ */

function displayResults(data) {

    resultSection.style.display = "block";


    const predictionElement =
        document.getElementById("prediction");

    const descriptionElement =
        document.getElementById(
            "predictionDescription"
        );


    /* -----------------------------
       PREDICTION
    ----------------------------- */

    if (Number(data.prediction) === 1) {

        predictionElement.textContent =
            "YES — Fake Job Posting";

        predictionElement.className =
            "prediction fake";

        descriptionElement.textContent =
            "The machine learning model detected patterns associated with a potentially fraudulent job posting.";

    }

    else {

        predictionElement.textContent =
            "NO — Real Job Posting";

        predictionElement.className =
            "prediction real";

        descriptionElement.textContent =
            "The machine learning model classified this posting as likely legitimate based on the extracted text.";

    }


    /* -----------------------------
       CONFIDENCE
    ----------------------------- */

    const confidence =
        Number(data.confidence || 0) * 100;


    document.getElementById(
        "confidence"
    ).textContent =
        confidence.toFixed(1) + "%";


    document.getElementById(
        "confidenceFill"
    ).style.width =
        confidence.toFixed(1) + "%";


    /* -----------------------------
       STATISTICS
    ----------------------------- */

    displayStatistics(
        data.statistics
    );


    /* -----------------------------
       ANALYSIS
    ----------------------------- */

    displayAnalysis(
        data.analysis
    );


    /* -----------------------------
       OCR TEXT
    ----------------------------- */

    document.getElementById(
        "ocrText"
    ).textContent =
        data.extracted_text ||
        "No text extracted.";


    /* -----------------------------
       SCROLL TO RESULT
    ----------------------------- */

    window.scrollTo({

        top:
            resultSection.offsetTop - 80,

        behavior: "smooth"

    });

}


/* ================================
   DISPLAY STATISTICS
================================ */

function displayStatistics(statistics) {

    if (!statistics) {
        return;
    }


    document.getElementById(
        "wordCount"
    ).textContent =
        statistics.word_count || 0;


    document.getElementById(
        "characterCount"
    ).textContent =
        statistics.character_count || 0;


    document.getElementById(
        "sentenceCount"
    ).textContent =
        statistics.sentence_count || 0;

}


/* ================================
   DISPLAY ML ANALYSIS
================================ */

function displayAnalysis(analysis) {

    if (!analysis) {
        return;
    }


    const riskLevel =
        document.getElementById(
            "riskLevel"
        );


    const riskDescription =
        document.getElementById(
            "riskDescription"
        );


    /* -----------------------------
       RISK LEVEL
    ----------------------------- */

    riskLevel.textContent =
        analysis.risk_level ||
        "Unknown";


    /* -----------------------------
       RISK DESCRIPTION
       Comes directly from backend
    ----------------------------- */

    riskDescription.textContent =
        analysis.risk_description ||
        "Risk assessment generated from the machine learning prediction.";


    /* -----------------------------
       MODEL EXPLANATION
    ----------------------------- */

    displayExplanations(
        analysis.explanation || []
    );

}


/* ================================
   DISPLAY EXPLANATIONS
================================ */

function displayExplanations(explanations) {

    const container =
        document.getElementById(
            "explanationList"
        );


    container.innerHTML = "";


    if (
        !explanations ||
        explanations.length === 0
    ) {

        const item =
            document.createElement(
                "div"
            );


        item.className =
            "explanation-item";


        item.textContent =
            "No additional explanation available.";


        container.appendChild(item);

        return;
    }


    explanations.forEach(function (text) {

        const item =
            document.createElement(
                "div"
            );


        item.className =
            "explanation-item";


        item.textContent =
            "• " + text;


        container.appendChild(item);

    });

}


/* ================================
   SHOW ERROR
================================ */

function showError(message) {

    loadingCard.style.display = "none";

    resultSection.style.display = "none";

    errorCard.style.display = "block";


    errorMessage.textContent =
        message;


    window.scrollTo({

        top:
            errorCard.offsetTop - 80,

        behavior: "smooth"

    });

}


/* ================================
   RETRY
================================ */

errorRetryButton.addEventListener(
    "click",
    resetPage
);


/* ================================
   NEW ANALYSIS
================================ */

newAnalysisButton.addEventListener(
    "click",
    resetPage
);


/* ================================
   RESET PAGE
================================ */

function resetPage() {

    selectedFile = null;

    fileInput.value = "";

    imagePreview.src = "";


    uploadArea.style.display =
        "block";


    previewSection.style.display =
        "none";


    loadingCard.style.display =
        "none";


    resultSection.style.display =
        "none";


    errorCard.style.display =
        "none";


    window.scrollTo({

        top: 0,

        behavior: "smooth"

    });

}