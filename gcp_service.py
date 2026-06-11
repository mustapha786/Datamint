import os
import logging
import time
from typing import Dict, Any, List

# Configure logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("gcp_service")

# Try to import Google Cloud libraries. If not installed, we can fall back to dry-run
try:
    from google.cloud import bigquery
    from google.cloud import storage
    from google.api_core import exceptions
    GCP_LIBRARIES_AVAILABLE = True
except ImportError:
    GCP_LIBRARIES_AVAILABLE = False
    logger.warning("Google Cloud libraries not fully installed. Falling back to Dry Run mode only.")

class GCPService:
    @staticmethod
    def get_bigquery_client(project_id: str):
        if not GCP_LIBRARIES_AVAILABLE:
            raise RuntimeError("GCP Client Libraries are not available.")
        return bigquery.Client(project=project_id)

    @staticmethod
    def get_storage_client(project_id: str):
        if not GCP_LIBRARIES_AVAILABLE:
            raise RuntimeError("GCP Client Libraries are not available.")
        return storage.Client(project=project_id)

    @classmethod
    def create_bigquery_resources(cls, project_id: str, region: str, schema_json: Dict[str, Any], dry_run: bool = False) -> List[Dict[str, Any]]:
        """
        Creates BigQuery datasets and tables with fields, types, and descriptions.
        """
        results = []
        # We default dataset name based on standard naming or context, e.g. "schema_architect_dataset"
        dataset_id = "schema_architect_dataset"
        dataset_ref = f"{project_id}.{dataset_id}"

        tables = schema_json.get("tables", [])
        if not tables:
            return [{"status": "skipped", "message": "No tables found in schema."}]

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            logger.info(f"[DRY-RUN] Simulating BQ dataset creation: {dataset_ref} in {region}")
            time.sleep(0.5)
            results.append({
                "resource": f"Dataset: {dataset_ref}",
                "status": "created (simulated)",
                "details": f"Created in region {region} (Dry Run)"
            })

            for table in tables:
                table_name = table.get("table_name")
                table_ref = f"{dataset_ref}.{table_name}"
                logger.info(f"[DRY-RUN] Simulating BQ table creation: {table_ref}")
                cols = [f"{col.get('name')} ({col.get('type')})" for col in table.get("columns", [])]
                results.append({
                    "resource": f"Table: {table_ref}",
                    "status": "created (simulated)",
                    "details": f"Columns: {', '.join(cols)} (Dry Run)"
                })
                time.sleep(0.2)
            return results

        try:
            client = cls.get_bigquery_client(project_id)
            
            # Create Dataset
            dataset = bigquery.Dataset(dataset_ref)
            dataset.location = region
            try:
                dataset = client.create_dataset(dataset, exists_ok=True)
                results.append({
                    "resource": f"Dataset: {dataset_ref}",
                    "status": "created",
                    "details": f"Dataset created or verified in region {region}."
                })
            except Exception as e:
                results.append({
                    "resource": f"Dataset: {dataset_ref}",
                    "status": "failed",
                    "details": f"Failed to create dataset: {str(e)}"
                })
                return results

            # Create Tables
            for table in tables:
                table_name = table.get("table_name")
                table_ref = f"{dataset_ref}.{table_name}"
                
                # Build fields schema
                fields_schema = []
                for col in table.get("columns", []):
                    # Align with standard BQ types
                    col_type = col.get("type", "STRING").upper()
                    if col_type == "RECORD" or col_type == "STRUCT":
                        # Support simple types for now, fallback nested to string or handle appropriately
                        col_type = "STRING"
                    
                    fields_schema.append(
                        bigquery.SchemaField(
                            name=col.get("name"),
                            field_type=col_type,
                            mode=col.get("mode", "NULLABLE"),
                            description=col.get("description", "")
                        )
                    )

                bq_table = bigquery.Table(table_ref, schema=fields_schema)
                
                # Setup partition if requested
                partition_field = table.get("partition_by")
                if partition_field:
                    bq_table.time_partitioning = bigquery.TimePartitioning(
                        type_=bigquery.TimePartitioningType.DAY,
                        field=partition_field
                    )
                
                # Setup clustering if requested
                clustering_fields = table.get("cluster_by")
                if clustering_fields:
                    bq_table.clustering_fields = clustering_fields

                try:
                    # Delete table if it exists to overwrite fresh or create directly
                    client.delete_table(table_ref, not_found_ok=True)
                    created_table = client.create_table(bq_table)
                    results.append({
                        "resource": f"Table: {table_ref}",
                        "status": "created",
                        "details": f"Successfully created with {len(fields_schema)} columns."
                    })
                except Exception as e:
                    results.append({
                        "resource": f"Table: {table_ref}",
                        "status": "failed",
                        "details": f"Failed to create table: {str(e)}"
                    })

        except Exception as e:
            logger.error(f"GCP Resource creation failed: {str(e)}")
            results.append({
                "resource": "GCP Connection",
                "status": "failed",
                "details": f"Could not connect to BigQuery: {str(e)}"
            })

        return results

    @classmethod
    def create_gcs_resources(cls, project_id: str, region: str, schema_json: Dict[str, Any], dry_run: bool = False) -> List[Dict[str, Any]]:
        """
        Creates GCS Buckets and folders/prefixes.
        """
        results = []
        buckets = schema_json.get("buckets", [])
        if not buckets:
            return [{"status": "skipped", "message": "No buckets found in schema."}]

        fixed_bucket_name = f"{project_id}-schema-architect-bucket"

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            logger.info(f"[DRY-RUN] Simulating GCS bucket creation: {fixed_bucket_name} in {region}")
            time.sleep(0.5)
            results.append({
                "resource": f"GCS Bucket: {fixed_bucket_name}",
                "status": "created (simulated)",
                "details": f"Created in region {region} (Dry Run)"
            })
            for bucket_data in buckets:
                for folder in bucket_data.get("folders", []):
                    prefix = folder.get("prefix")
                    logger.info(f"[DRY-RUN] Simulating GCS folder creation: {fixed_bucket_name}/{prefix}")
                    results.append({
                        "resource": f"GCS Folder: {fixed_bucket_name}/{prefix}",
                        "status": "created (simulated)",
                        "details": f"Allowed formats: {', '.join(folder.get('allowed_formats', []))} (Dry Run)"
                    })
                    time.sleep(0.1)
            return results

        try:
            client = cls.get_storage_client(project_id)
            
            try:
                # Check if bucket exists, create if not
                bucket = client.bucket(fixed_bucket_name)
                if not bucket.exists():
                    bucket = client.create_bucket(bucket, location=region)
                    results.append({
                        "resource": f"GCS Bucket: {fixed_bucket_name}",
                        "status": "created",
                        "details": f"Bucket created in region {region}."
                    })
                else:
                    results.append({
                        "resource": f"GCS Bucket: {fixed_bucket_name}",
                        "status": "exists",
                        "details": "Bucket already exists, reusing."
                    })

                # Create folders/prefixes (directories are simulated with a placeholder file ending with '/')
                for bucket_data in buckets:
                    for folder in bucket_data.get("folders", []):
                        prefix = folder.get("prefix")
                        if not prefix.endswith('/'):
                            prefix += '/'
                        
                        blob = bucket.blob(prefix)
                        blob.upload_from_string('', content_type='application/x-directory')
                        results.append({
                            "resource": f"GCS Folder: {fixed_bucket_name}/{prefix}",
                            "status": "created",
                            "details": f"Folder prefix verified."
                        })

            except Exception as e:
                results.append({
                    "resource": f"GCS Bucket: {fixed_bucket_name}",
                    "status": "failed",
                    "details": f"Failed operation: {str(e)}"
                })

        except Exception as e:
            logger.error(f"GCS client connection failed: {str(e)}")
            results.append({
                "resource": "GCP GCS Connection",
                "status": "failed",
                "details": f"Could not connect to Google Cloud Storage: {str(e)}"
            })

        return results

    @classmethod
    def upload_synthetic_data_to_bigquery(cls, project_id: str, schema_json: Dict[str, Any], synthetic_data: Dict[str, Any], dry_run: bool = False) -> List[Dict[str, Any]]:
        """
        Inserts generated synthetic rows into BQ.
        """
        results = []
        dataset_id = "schema_architect_dataset"

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            for table_name, rows in synthetic_data.items():
                logger.info(f"[DRY-RUN] Simulating uploading {len(rows)} rows to BigQuery table {table_name}")
                time.sleep(0.5)
                results.append({
                    "table": table_name,
                    "rows_inserted": len(rows),
                    "status": "success (simulated)",
                    "details": f"Simulated insert of {len(rows)} records. Sample: {rows[0] if rows else 'None'}"
                })
            return results

        try:
            client = cls.get_bigquery_client(project_id)
            for table_name, rows in synthetic_data.items():
                table_ref = f"{project_id}.{dataset_id}.{table_name}"
                try:
                    # Load rows into BigQuery
                    errors = client.insert_rows_json(table_ref, rows)
                    if not errors:
                        results.append({
                            "table": table_name,
                            "rows_inserted": len(rows),
                            "status": "success",
                            "details": f"Successfully inserted {len(rows)} rows into {table_name}."
                        })
                    else:
                        results.append({
                            "table": table_name,
                            "rows_inserted": 0,
                            "status": "failed",
                            "details": f"Insert errors: {errors}"
                        })
                except Exception as e:
                    results.append({
                        "table": table_name,
                        "rows_inserted": 0,
                        "status": "failed",
                        "details": f"Failed uploading: {str(e)}"
                    })
        except Exception as e:
            results.append({
                "table": "all",
                "rows_inserted": 0,
                "status": "failed",
                "details": f"Could not initiate BigQuery connection: {str(e)}"
            })

        return results

    @classmethod
    def upload_synthetic_files_to_gcs(cls, project_id: str, bucket_name: str, synthetic_files: List[Dict[str, Any]], dry_run: bool = False) -> List[Dict[str, Any]]:
        """
        Uploads generated synthetic documents into GCS.
        """
        results = []
        fixed_bucket_name = f"{project_id}-schema-architect-bucket"

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            for file_item in synthetic_files:
                prefix = file_item.get("folder_prefix", "")
                filename = file_item.get("filename", "doc.txt")
                content_len = len(file_item.get("content", ""))
                logger.info(f"[DRY-RUN] Simulating file upload to GCS: gs://{fixed_bucket_name}/{prefix}{filename} ({content_len} bytes)")
                time.sleep(0.3)
                results.append({
                    "file": f"gs://{fixed_bucket_name}/{prefix}{filename}",
                    "status": "success (simulated)",
                    "details": f"Uploaded {content_len} bytes of synthetic text (Dry Run)."
                })
            return results

        try:
            client = cls.get_storage_client(project_id)
            bucket = client.bucket(fixed_bucket_name)
            
            for file_item in synthetic_files:
                prefix = file_item.get("folder_prefix", "")
                filename = file_item.get("filename", "doc.txt")
                content = file_item.get("content", "")
                metadata = file_item.get("metadata", {})

                full_path = f"{prefix}{filename}"
                blob = bucket.blob(full_path)
                
                # Inject custom metadata
                if metadata:
                    blob.metadata = {str(k): str(v) for k, v in metadata.items()}

                try:
                    blob.upload_from_string(content, content_type='text/plain')
                    results.append({
                        "file": f"gs://{fixed_bucket_name}/{full_path}",
                        "status": "success",
                        "details": f"Uploaded successfully. Size: {len(content)} bytes."
                    })
                except Exception as e:
                    results.append({
                        "file": f"gs://{fixed_bucket_name}/{full_path}",
                        "status": "failed",
                        "details": f"Upload failed: {str(e)}"
                    })
        except Exception as e:
            results.append({
                "file": "all",
                "status": "failed",
                "details": f"Could not connect to storage bucket: {str(e)}"
            })

        return results

    @classmethod
    def list_resources(cls, project_id: str, dry_run: bool = False) -> Dict[str, Any]:
        """
        Lists tables in schema_architect_dataset and files in fixed GCS bucket.
        """
        dataset_id = "schema_architect_dataset"
        fixed_bucket_name = f"{project_id}-schema-architect-bucket"
        
        tables = []
        files = []

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            # Simulate resources
            tables = [{"id": "mock_table_1", "type": "TABLE"}, {"id": "mock_table_2", "type": "TABLE"}]
            files = [{"name": "mock_folder/mock_file.txt", "size": 1024}]
            return {"tables": tables, "files": files}

        # Fetch BQ Tables
        try:
            bq_client = cls.get_bigquery_client(project_id)
            dataset_ref = bq_client.dataset(dataset_id)
            bq_tables = list(bq_client.list_tables(dataset_ref))
            for t in bq_tables:
                tables.append({
                    "id": t.table_id,
                    "type": t.table_type
                })
        except Exception as e:
            logger.error(f"Error listing BQ tables: {e}")

        # Fetch GCS Files
        try:
            gcs_client = cls.get_storage_client(project_id)
            bucket = gcs_client.bucket(fixed_bucket_name)
            if bucket.exists():
                blobs = list(bucket.list_blobs())
                for b in blobs:
                    # Skip empty placeholder folders
                    if b.name.endswith('/') and b.size == 0:
                        continue
                    files.append({
                        "name": b.name,
                        "size": b.size
                    })
        except Exception as e:
            logger.error(f"Error listing GCS files: {e}")

        return {"tables": tables, "files": files}

    @classmethod
    def delete_resources(cls, project_id: str, tables_to_delete: List[str], files_to_delete: List[str], dry_run: bool = False) -> Dict[str, Any]:
        """
        Deletes specified tables and files.
        """
        dataset_id = "schema_architect_dataset"
        fixed_bucket_name = f"{project_id}-schema-architect-bucket"
        results = []

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            for t in tables_to_delete:
                results.append({"resource": f"Table {t}", "status": "deleted (simulated)"})
            for f in files_to_delete:
                results.append({"resource": f"File {f}", "status": "deleted (simulated)"})
            return {"results": results}

        # Delete BQ Tables
        if tables_to_delete:
            try:
                bq_client = cls.get_bigquery_client(project_id)
                for t in tables_to_delete:
                    table_ref = f"{project_id}.{dataset_id}.{t}"
                    try:
                        bq_client.delete_table(table_ref, not_found_ok=True)
                        results.append({"resource": f"Table {t}", "status": "deleted"})
                    except Exception as e:
                        results.append({"resource": f"Table {t}", "status": f"failed: {e}"})
            except Exception as e:
                logger.error(f"Error deleting BQ tables: {e}")

        # Delete GCS Files
        if files_to_delete:
            try:
                gcs_client = cls.get_storage_client(project_id)
                bucket = gcs_client.bucket(fixed_bucket_name)
                for f in files_to_delete:
                    try:
                        blob = bucket.blob(f)
                        blob.delete()
                        results.append({"resource": f"File {f}", "status": "deleted"})
                    except Exception as e:
                        results.append({"resource": f"File {f}", "status": f"failed: {e}"})
            except Exception as e:
                logger.error(f"Error deleting GCS files: {e}")

        return {"results": results}

    @classmethod
    def read_bq_table(cls, project_id: str, table_name: str, limit: int = 50, dry_run: bool = False) -> Dict[str, Any]:
        """
        Reads top rows from a BQ table.
        """
        dataset_id = "schema_architect_dataset"

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            return {"rows": [{"col1": "mock1", "col2": "mock2"}], "message": "Simulated BQ read."}

        try:
            bq_client = cls.get_bigquery_client(project_id)
            query = f"SELECT * FROM `{project_id}.{dataset_id}.{table_name}` LIMIT {limit}"
            query_job = bq_client.query(query)
            results = query_job.result()
            
            rows = [dict(row) for row in results]
            return {"rows": rows}
        except Exception as e:
            return {"error": str(e)}

    @classmethod
    def read_gcs_file(cls, project_id: str, file_path: str, dry_run: bool = False) -> Dict[str, Any]:
        """
        Reads content of a GCS file.
        """
        fixed_bucket_name = f"{project_id}-schema-architect-bucket"

        if dry_run or not GCP_LIBRARIES_AVAILABLE:
            return {"content": f"Simulated content for {file_path}", "message": "Simulated GCS read."}

        try:
            gcs_client = cls.get_storage_client(project_id)
            bucket = gcs_client.bucket(fixed_bucket_name)
            blob = bucket.blob(file_path)
            content = blob.download_as_text()
            return {"content": content}
        except Exception as e:
            return {"error": str(e)}
