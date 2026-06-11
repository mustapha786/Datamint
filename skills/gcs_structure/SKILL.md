# Skill: GCS Bucket Structure Design

## Metadata
- **ID:** gcs_structure
- **Name:** GCS Bucket Layout Architect
- **Description:** Best practices and instructions for translating unstructured business content (images, PDFs, raw logs, backups) into optimal Google Cloud Storage bucket and folder configurations.
- **Version:** 1.0.0

## Goal
Design clean, scalable, and secure GCS layouts, folder naming structures, and metadata tags for storing and organizing unstructured/semi-structured business documents.

## Design Rules
1. **Bucket Naming Conventions:**
   - ALL resources MUST be placed inside a SINGLE fixed bucket. Do NOT invent multiple bucket names.
   - You MUST name the bucket exactly: `<project_id>-schema-architect-bucket`.
2. **Directory and Prefix Organization:**
   - Establish clean folder paths using `/` as folder delimiters inside the single bucket.
   - Use folder hierarchies that align with retrieval/access patterns. E.g., organizing images by entity and date: `uploads/images/YYYY/MM/`.
   - Organize raw logs or temporal datasets into Hive-partition formats: `logs/year=YYYY/month=MM/day=DD/` to support external query engines like BigQuery or Spark.
3. **Metadata and Formats:**
   - Document the expected file formats for each folder prefix (e.g., `.jpg`, `.pdf`, `.json`, `.csv`).
   - Define custom metadata tags for search/indexing (e.g., `customer-id`, `status`, `upload-timestamp`, `document-type`).

## Output Format
Always return the GCS layout as a clean JSON block adhering to this structure:
```json
{
  "database_type": "gcs",
  "buckets": [
    {
      "bucket_name": "<project_id>-schema-architect-bucket",
      "description": "Central data lake bucket for the schema architect.",
      "storage_class": "STANDARD",
      "folders": [
        {
          "prefix": "uploads/images/",
          "description": "Folder to store uploaded user profile images.",
          "allowed_formats": [".jpg", ".png", ".webp"],
          "metadata_tags": ["user-id", "upload-date"]
        }
      ]
    }
  ]
}
```
