# GCP Schema Architect

**GCP Schema Architect** is a skill-driven data architect application that uses Google Agent Development Kit (ADK) to generate schemas, provision resources, and synthesize data in Google Cloud Platform (GCP).

## Features

*   **Schema Generation**: Generates data schemas based on a given business context and database preferences (structured, unstructured, or both) using Google Cloud AI (Vertex AI).
*   **Resource Provisioning**: Provisions resources based on the generated schemas in Google Cloud.
*   **Synthetic Data Generation**: Synthesizes sample data for the generated schemas and provisions it to your GCP resources (like BigQuery or Cloud Storage).
*   **Interactive Chat**: Uses a conversational interface for providing business contexts and updating preferences.
*   **FastAPI Backend**: Built with FastAPI for high-performance API endpoints and easy extensibility.

## Technologies Used

*   **FastAPI**: Web framework for the backend API.
*   **Uvicorn**: ASGI web server.
*   **Google Cloud Vertex AI**: For leveraging AI models to generate schemas and synthetic data.
*   **Google Cloud BigQuery**: Used for structured data schemas and storage.
*   **Google Cloud Storage**: Used for unstructured data schemas and file storage.
*   **Google ADK (Agent Development Kit)**: Framework for building the skill-driven data architect agent.

## Prerequisites

1.  **Python 3.8+**: Ensure you have Python installed.
2.  **Google Cloud Platform Account**: You must have a GCP account and a project.
3.  **Google Cloud SDK (gcloud)**: Installed and configured on your machine.
4.  **GCP Permissions**: The service account or user credentials you use must have permissions to access Vertex AI, BigQuery, and Cloud Storage in your project.

## Local Setup & Installation

1.  **Clone or Navigate to the Directory**:
    Open your terminal and navigate to the project directory:
    ```bash
    cd /usr/local/google/home/golammostapha/gcp-schema-architect
    ```

2.  **Activate Virtual Environment (Optional but Recommended)**:
    If you want to use the existing `venv` or create a new one:
    ```bash
    source venv/bin/activate
    ```
    *(If the `venv` doesn't exist or doesn't work, create a new one with `python3 -m venv venv` and activate it).*

3.  **Install Dependencies**:
    Install all required Python packages from the `requirements.txt` file:
    ```bash
    pip install -r requirements.txt
    ```

4.  **Authenticate with Google Cloud**:
    To allow the application to interact with GCP services, authenticate using your Google Cloud account:
    ```bash
    gcloud auth application-default login
    ```
    This sets up your default credentials which the `google-cloud-*` libraries will pick up automatically. Also, ensure your GCP project is properly set:
    ```bash
    gcloud config set project <YOUR_PROJECT_ID>
    ```

## Running the Application

To start the application locally, run the `app.py` script:

```bash
python3 app.py
```

Alternatively, you can start the application directly using Uvicorn:

```bash
uvicorn app:app --host 0.0.0.0 --port 8080 --reload
```

Once the server is running, the application will be accessible at:
*   **Application**: `http://localhost:8080/`
*   **API Documentation (Swagger UI)**: `http://localhost:8080/docs`
*   **API Documentation (ReDoc)**: `http://localhost:8080/redoc`

The web application's frontend is served from the `static/` directory. If you visit `http://localhost:8080/`, it will load the `index.html` file located in that folder.
