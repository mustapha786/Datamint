# Skill: BigQuery Schema Design

## Metadata
- **ID:** bigquery_schema
- **Name:** BigQuery Schema Design Architect
- **Description:** Best practices and instructions for translating business requirements into optimal BigQuery schemas.
- **Version:** 1.0.0

## Goal
Guide the design of highly performant, query-optimized, and cost-effective BigQuery tables based on the user's business context.

## Design Rules
1. **Naming Conventions:**
   - Use `lower_snake_case` for all table and column names.
   - Table names must be plural nouns (e.g., `customers`, `orders`, `transaction_logs`).
2. **Schema Definition Structure:**
   - Every column must have a explicit data type (`STRING`, `INT64`, `NUMERIC`, `FLOAT64`, `BOOLEAN`, `TIMESTAMP`, `DATE`, `GEOGRAPHY`, `JSON`, `RECORD`).
   - Every column must include a concise, clear `description` that explains its business value.
   - Identify relationships clearly by referencing `PRIMARY KEY` and `FOREIGN KEY` equivalents in the description or table level metadata to allow correct ER diagram generation.
3. **Partitioning and Clustering:**
   - For high-volume tables (e.g., transactions, logs, history), always recommend a partitioning field (typically a `DATE` or `TIMESTAMP` column).
   - Suggest clustering keys on columns frequently used in `WHERE` filters (e.g., `customer_id`, `status`).
4. **Denormalization vs Nested/Repeated Fields:**
   - Recommend standard normalization for basic transactional operations.
   - For complex, deep hierarchies (like line items in an order), leverage nested and repeated structures (`RECORD` mode `REPEATED`) to optimize BigQuery query performance.

## Output Format
Always return the generated schema as a clean JSON block adhering to this structure:
```json
{
  "database_type": "bigquery",
  "tables": [
    {
      "table_name": "example_table",
      "description": "Short description of table purpose.",
      "partition_by": "optional_column_name_or_null",
      "cluster_by": ["optional_column_1", "optional_column_2"],
      "columns": [
        {
          "name": "id",
          "type": "STRING",
          "mode": "REQUIRED",
          "description": "Unique identifier for this record."
        }
      ],
      "relationships": [
        {
          "type": "one-to-many",
          "target_table": "other_table",
          "column": "id",
          "target_column": "example_id"
        }
      ]
    }
  ]
}
```
