# Skill: Synthetic Data Generation

## Metadata
- **ID:** synthetic_data
- **Name:** Realistic Data Synthesizer
- **Description:** Best practices and rules for generating representative, highly relevant synthetic data that strictly matches a given schema.
- **Version:** 1.0.0

## Goal
Generate realistic, complete, and consistent synthetic records or files to populate newly created database tables or GCS buckets, supporting development and staging environments.

## Design Rules
1. **Realistic Representations:**
   - Avoid generic strings like "test_1", "test_2".
   - Use actual realistic mock names (e.g., "John Doe", "Sarah Connor"), realistic addresses, real-looking email addresses, realistic e-commerce products (e.g., "Ultralight Running Shoes", "Ergonomic Office Chair"), and matching numeric bounds.
2. **Referential Integrity:**
   - Maintain relationships across tables. For example, if table `orders` has a `customer_id` field, ensure the generated values match valid IDs generated in the `customers` table.
   - If an order has child line-items in `order_items`, make sure the foreign key references exist.
3. **Data Types & Format Compliance:**
   - Integers must be valid integers.
   - Numeric fields must match scale and precision.
   - Timestamps must follow ISO-8601 UTC format (`YYYY-MM-DDTHH:MM:SSZ`) or default to standard Date types as required.
   - Boolean values must be `true` or `false` (valid JSON booleans).
4. **Unstructured Mock Files:**
   - For GCS documents, generate actual textual file bodies (e.g., high-quality product review comments, markdown templates, or log streams) that conform to the target file formats.

## Output Format
Always return the synthetic data as a JSON block matching the requested quantity.
- For BigQuery tables, return a list of rows per table name:
```json
{
  "synthetic_data": {
    "customers": [
      { "id": "cust_101", "name": "John Doe", "email": "john.doe@example.com", "created_at": "2026-01-15T08:30:00Z" }
    ],
    "orders": [
      { "id": "ord_5001", "customer_id": "cust_101", "amount": 129.99, "order_date": "2026-05-10T14:22:00Z" }
    ]
  }
}
```
- For GCS folder/files, return a mapping of filename/path to file contents:
```json
{
  "synthetic_files": [
    {
      "folder_prefix": "uploads/images/",
      "filename": "review_sample_1.txt",
      "content": "This is a detailed textual product review explaining how comfortable the shoes are. Highly recommended!",
      "metadata": {
        "user-id": "cust_101",
        "upload-date": "2026-05-12"
      }
    }
  ]
}
```
