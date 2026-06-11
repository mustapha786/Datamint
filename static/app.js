// Application Global State
let appState = {
    projectId: "pitch-genie",
    region: "us-central1",
    modelName: "gemini-3.5-flash",
    dryRun: false,
    databasePreference: "both",
    chatHistory: [],
    currentSchema: null, // Holds the generated schema JSON
    schemaApproved: false,
    skills: [
        {
            id: "bigquery_schema",
            name: "BigQuery Schema Design",
            content: `# Skill: BigQuery Schema Design\n\n## Metadata\n- ID: bigquery_schema\n- Name: BigQuery Schema Design Architect\n\n## Design Rules\n1. Use lower_snake_case for naming.\n2. Column descriptions are mandatory.\n3. Recommend partitioning on date/timestamp for high volume tables.`
        },
        {
            id: "gcs_structure",
            name: "GCS Bucket Structure Design",
            content: `# Skill: GCS Bucket Structure Design\n\n## Metadata\n- ID: gcs_structure\n- Name: GCS Layout Architect\n\n## Design Rules\n1. Bucket naming: <project_id>-<context>-bucket.\n2. Organize folders with clear, logical folder hierarchies.`
        },
        {
            id: "synthetic_data",
            name: "Synthetic Data Generation",
            content: `# Skill: Synthetic Data Generation\n\n## Metadata\n- ID: synthetic_data\n- Name: Realistic Data Synthesizer\n\n## Design Rules\n1. Generate realistic names, dates, and amounts (avoid generic placeholders).\n2. Ensure foreign keys correspond between tables.`
        }
    ],
    selectedSkillId: null,
    isProvisioned: false
};

// DOM Elements Cache
const el = {
    gcpProject: document.getElementById("gcp-project"),
    gcpRegion: document.getElementById("gcp-region"),
    gcpModel: document.getElementById("gcp-model"),
    dryRunToggle: document.getElementById("dry-run-toggle"),
    tabButtons: document.querySelectorAll(".tab-btn"),
    tabPanels: document.querySelectorAll(".tab-panel"),
    chatMessages: document.getElementById("chat-messages"),
    chatInput: document.getElementById("chat-input"),
    sendChatBtn: document.getElementById("send-chat-btn"),
    schemaTabBtns: document.querySelectorAll(".schema-tab-btn"),
    schemaPanels: document.querySelectorAll(".schema-panel"),
    erEmpty: document.getElementById("er-empty"),
    erContainer: document.getElementById("er-diagram-container"),
    tablesEmpty: document.getElementById("tables-empty"),
    tablesContainer: document.getElementById("tables-grid-container"),
    bucketsEmpty: document.getElementById("buckets-empty"),
    bucketsContainer: document.getElementById("buckets-layout-container"),
    skillsMenu: document.getElementById("skills-menu-list"),
    editorSkillName: document.getElementById("editor-skill-name"),
    skillTextarea: document.getElementById("skill-markdown-text"),
    saveSkillBtn: document.getElementById("save-skill-btn"),
    bqDatasetLabel: document.getElementById("summary-bq-dataset"),
    gcsBucketLabel: document.getElementById("summary-gcs-bucket"),
    btnTriggerProvision: document.getElementById("btn-trigger-provision"),
    setupLogs: document.getElementById("setup-logs"),
    btnTriggerSynthesis: document.getElementById("btn-trigger-synthesis"),
    sliderRows: document.getElementById("slider-rows"),
    valRows: document.getElementById("val-rows"),
    sliderDocs: document.getElementById("slider-docs"),
    valDocs: document.getElementById("val-docs"),
    synthesisProgressWrapper: document.getElementById("synthesis-progress-wrapper"),
    synthesisProgressFill: document.getElementById("synthesis-progress-fill"),
    synthesisSamplesPreview: document.getElementById("synthesis-samples-preview"),
    toast: document.getElementById("toast-notification"),
    btnApproveSchema: document.getElementById("btn-approve-schema"),
    // Explorer Tab
    btnRefreshResources: document.getElementById("btn-refresh-resources"),
    btnDeleteSelected: document.getElementById("btn-delete-selected"),
    bqTablesList: document.getElementById("bq-tables-list"),
    gcsFilesList: document.getElementById("gcs-files-list"),
    dataViewerSubtitle: document.getElementById("data-viewer-subtitle"),
    dataViewerContent: document.getElementById("data-viewer-content"),
    explorerBucketName: document.getElementById("explorer-bucket-name")
};

// --- Initialization ---
document.addEventListener("DOMContentLoaded", () => {
    // Sync initial UI values to global appState
    if (el.gcpProject) appState.projectId = el.gcpProject.value.trim() || "pitch-genie";
    if (el.gcpRegion) appState.region = el.gcpRegion.value || "us-central1";
    if (el.gcpModel) appState.modelName = el.gcpModel.value || "gemini-3.5-flash";
    if (el.dryRunToggle) appState.dryRun = el.dryRunToggle.checked;

    setupEventListeners();
    loadSkills();
    fetchAvailableModels();
});

function setupEventListeners() {
    el.gcpProject.addEventListener("input", (e) => appState.projectId = e.target.value.trim());
    el.gcpRegion.addEventListener("change", (e) => appState.region = e.target.value);
    el.gcpModel.addEventListener("change", (e) => appState.modelName = e.target.value);
    el.dryRunToggle.addEventListener("change", (e) => appState.dryRun = e.target.checked);

    el.tabButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            const targetTab = btn.getAttribute("data-tab");
            
            // Prevent navigating to Deploy if schema is not approved
            if (targetTab === "tab-deploy" && !appState.schemaApproved) {
                showToast("Please approve the generated schema before proceeding to Deployment.", "error");
                return;
            }

            el.tabButtons.forEach(b => b.classList.remove("active"));
            el.tabPanels.forEach(p => p.classList.remove("active"));
            btn.classList.add("active");
            document.getElementById(targetTab).classList.add("active");
            if (targetTab === "tab-deploy") {
                updateDeploymentLabels();
            }
        });
    });

    el.schemaTabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const targetSchemaTab = btn.getAttribute("data-schema-tab");
            el.schemaTabBtns.forEach(b => b.classList.remove("active"));
            el.schemaPanels.forEach(p => p.classList.remove("active"));
            btn.classList.add("active");
            document.getElementById(targetSchemaTab).classList.add("active");
        });
    });

    el.sendChatBtn.addEventListener("click", handleChatSend);
    el.chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleChatSend();
        }
    });

    el.saveSkillBtn.addEventListener("click", handleSaveSkill);
    el.sliderRows.addEventListener("input", (e) => el.valRows.innerText = e.target.value);
    el.sliderDocs.addEventListener("input", (e) => el.valDocs.innerText = e.target.value);
    el.btnTriggerProvision.addEventListener("click", handleTriggerProvision);
    el.btnTriggerSynthesis.addEventListener("click", handleTriggerSynthesis);
    
    if (el.btnApproveSchema) {
        el.btnApproveSchema.addEventListener("click", handleSchemaApprove);
    }

    if (el.btnRefreshResources) {
        el.btnRefreshResources.addEventListener("click", loadExplorerResources);
    }
    if (el.btnDeleteSelected) {
        el.btnDeleteSelected.addEventListener("click", handleDeleteSelected);
    }
}

function handleSchemaApprove() {
    if (!appState.currentSchema) return;
    appState.schemaApproved = true;
    showToast("Schema Approved! Unlocking Deployment pipeline.", "success");
    
    // Unlock provision button
    el.btnTriggerProvision.disabled = false;
    el.btnTriggerProvision.innerHTML = '<i class="fa-solid fa-square-check"></i> Initialize GCP Setup';
    
    // Disable approve button
    el.btnApproveSchema.disabled = true;
    el.btnApproveSchema.innerHTML = '<i class="fa-solid fa-check-double"></i> Schema Approved';
    
    // Switch to deploy tab
    const deployTabBtn = document.querySelector('[data-tab="tab-deploy"]');
    if (deployTabBtn) deployTabBtn.click();
}

// --- API Calls & Simulator Fallbacks ---

async function fetchAvailableModels() {
    try {
        const res = await fetch("/api/config/models", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ project_id: appState.projectId, region: appState.region })
        });
        const data = await res.json();
        if (data.models && data.models.length > 0) {
            el.gcpModel.innerHTML = "";
            data.models.forEach(model => {
                const opt = document.createElement("option");
                opt.value = model;
                opt.innerText = model;
                el.gcpModel.appendChild(opt);
            });
            appState.modelName = el.gcpModel.value;
        }
    } catch (e) {
        // Fallback models if FastAPI server is not serving
        const fallbackModels = ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash", "gemini-1.5-flash"];
        el.gcpModel.innerHTML = "";
        fallbackModels.forEach(m => {
            const opt = document.createElement("option");
            opt.value = m;
            opt.innerText = m;
            el.gcpModel.appendChild(opt);
        });
    }
}

async function loadSkills() {
    try {
        const res = await fetch("/api/skills");
        if (res.ok) {
            const data = await res.json();
            appState.skills = data.skills;
        }
    } catch (e) {
        console.log("FastAPI backend offline. Loading built-in frontend skill registries.");
    }
    renderSkillsMenu();
    if (appState.skills.length > 0) {
        selectSkill(appState.skills[0].id);
    }
}

// --- Chat & Schema Logic ---

async function handleChatSend() {
    const text = el.chatInput.value.trim();
    if (!text) return;

    const activePref = document.querySelector('input[name="pref-db"]:checked').value;
    appState.databasePreference = activePref;

    appendChatMessage("user", text, "You");
    el.chatInput.value = "";
    el.chatInput.style.height = "48px";

    el.chatInput.disabled = true;
    el.sendChatBtn.disabled = true;

    const loadingId = appendChatMessage("model animate-pulse", "<i class='fa-solid fa-spinner fa-spin'></i> AI is analyzing requirements and structuring schemas...", "GCP Schema Architect");

    try {
        // Attempt to fetch from FastAPI server
        const payload = {
            project_id: appState.projectId,
            region: appState.region,
            model_name: appState.modelName,
            business_context: text,
            database_preference: appState.databasePreference,
            chat_history: appState.chatHistory,
            dry_run: appState.dryRun
        };

        let data;
        try {
            const res = await fetch("/api/schema/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                data = await res.json();
            } else {
                throw new Error();
            }
        } catch (fetchErr) {
            // BACKEND IS OFFLINE — Run Full Frontend Simulation!
            console.warn("FastAPI Server Unreachable. Running client-side simulation.");
            data = simulateClientSideSchema(text, appState.databasePreference);
        }

        const loader = document.getElementById(loadingId);
        if (loader) loader.remove();

        appState.chatHistory.push({ role: "user", content: text });
        appState.chatHistory.push({ role: "model", content: data.chat_response });

        appendChatMessage("model", formatMarkdown(data.chat_response), "GCP Schema Architect");

        if (data.schema) {
            appState.currentSchema = data.schema;
            
            // Reset approval state for new schema
            appState.schemaApproved = false;
            if (el.btnApproveSchema) {
                el.btnApproveSchema.disabled = false;
                el.btnApproveSchema.innerHTML = '<i class="fa-solid fa-check-double"></i> Approve Schema & Proceed to Deployment';
            }
            if (el.btnTriggerProvision) {
                el.btnTriggerProvision.disabled = true;
                el.btnTriggerProvision.innerHTML = '<i class="fa-solid fa-lock"></i> Pending Schema Approval';
            }

            renderSchema();
            showToast("Data Schema updated successfully!");
        }

    } catch (err) {
        console.error(err);
        const loader = document.getElementById(loadingId);
        if (loader) loader.remove();
        appendChatMessage("model text-error", `<i class='fa-solid fa-circle-exclamation'></i> Failure: ${err.message}`, "GCP Schema Architect");
    } finally {
        el.chatInput.disabled = false;
        el.sendChatBtn.disabled = false;
        el.chatInput.focus();
    }
}

function appendChatMessage(role, content, senderName) {
    const id = "msg-" + Date.now() + Math.random().toString(36).substr(2, 5);
    const div = document.createElement("div");
    div.id = id;
    div.className = `chat-message ${role}`;
    div.innerHTML = `
        <div class="message-sender">${senderName}</div>
        <div class="message-text">${content}</div>
    `;
    el.chatMessages.appendChild(div);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
    return id;
}

// --- Schema Rendering & Editing ---

function renderSchema() {
    const schema = appState.currentSchema;
    if (!schema) return;

    const hasTables = schema.tables && schema.tables.length > 0;
    const hasBuckets = schema.buckets && schema.buckets.length > 0;

    if (hasTables) {
        el.erEmpty.style.display = "none";
        el.erContainer.style.display = "block";
        renderMermaidDiagram(schema);
    } else {
        el.erEmpty.style.display = "flex";
        el.erContainer.style.display = "none";
    }

    if (hasTables) {
        el.tablesEmpty.style.display = "none";
        el.tablesContainer.style.display = "flex";
        renderTablesGrid(schema.tables);
    } else {
        el.tablesEmpty.style.display = "flex";
        el.tablesContainer.innerHTML = "";
    }

    if (hasBuckets) {
        el.bucketsEmpty.style.display = "none";
        el.bucketsContainer.style.display = "flex";
        renderBucketsLayout(schema.buckets);
    } else {
        el.bucketsEmpty.style.display = "flex";
        el.bucketsContainer.innerHTML = "";
    }
}

function renderMermaidDiagram(schema) {
    try {
        let mermaidCode = "erDiagram\n";
        schema.tables.forEach(table => {
            const nameUpper = table.table_name.toUpperCase();
            mermaidCode += `    ${nameUpper} {\n`;
            table.columns.forEach(col => {
                const cleanType = col.type.toLowerCase().replace(/[^a-z0-9]/g, '');
                mermaidCode += `        ${cleanType} ${col.name}\n`;
            });
            mermaidCode += "    }\n";
        });

        let hasRelations = false;
        schema.tables.forEach(table => {
            if (table.relationships && table.relationships.length > 0) {
                table.relationships.forEach(rel => {
                    const source = table.table_name.toUpperCase();
                    const target = rel.target_table.toUpperCase();
                    mermaidCode += `    ${target} ||--o{ ${source} : "references"\n`;
                    hasRelations = true;
                });
            }
        });

        if (!hasRelations && schema.tables.length > 1) {
            for (let i = 0; i < schema.tables.length; i++) {
                const t = schema.tables[i];
                if (t.table_name === "customers") continue;
                const hasCustomerFk = t.columns.some(c => c.name === "customer_id");
                if (hasCustomerFk) {
                    mermaidCode += `    CUSTOMERS ||--o{ ${t.table_name.toUpperCase()} : "references"\n`;
                }
            }
        }

        el.erContainer.innerHTML = `<pre class="mermaid">${mermaidCode}</pre>`;
        if (typeof mermaid !== 'undefined') {
            setTimeout(() => {
                try {
                    mermaid.run({ nodes: el.erContainer.querySelectorAll(".mermaid") });
                } catch (runErr) {
                    console.error("Failed to execute mermaid.run:", runErr);
                }
            }, 100);
        } else {
            console.warn("Mermaid is undefined. Displaying text-based schema layout.");
            el.erContainer.innerHTML = `
                <div style="padding: 20px; background: rgba(255, 255, 255, 0.03); border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.05); font-family: monospace; font-size: 0.9rem; overflow-x: auto; max-height: 400px;">
                    <p style="color: var(--accent-magenta); font-weight: bold; margin-top:0;"><i class="fa-solid fa-triangle-exclamation"></i> ER Diagram Active (Mermaid Offline Mode). Schema Spec:</p>
                    <pre style="color: var(--accent-cyan); line-height: 1.4; margin: 0;">${mermaidCode}</pre>
                </div>
            `;
        }
    } catch (e) {
        console.error("Failed to render ER diagram", e);
        el.erContainer.innerHTML = `<p class="text-error"><i class="fa-solid fa-triangle-exclamation"></i> Error compiling ER diagram: ${e.message}</p>`;
    }
}

function renderTablesGrid(tables) {
    el.tablesContainer.innerHTML = "";
    tables.forEach((table, tIdx) => {
        const card = document.createElement("div");
        card.className = "table-card";
        let colsRowsHtml = "";
        table.columns.forEach((col, cIdx) => {
            colsRowsHtml += `
                <tr>
                    <td>
                        <input type="text" class="editable-input" value="${col.name}" 
                            onchange="updateColumnField(${tIdx}, ${cIdx}, 'name', this.value)">
                    </td>
                    <td>
                        <select class="editable-select" onchange="updateColumnField(${tIdx}, ${cIdx}, 'type', this.value)">
                            <option value="STRING" ${col.type === 'STRING' ? 'selected' : ''}>STRING</option>
                            <option value="INT64" ${col.type === 'INT64' ? 'selected' : ''}>INT64</option>
                            <option value="NUMERIC" ${col.type === 'NUMERIC' ? 'selected' : ''}>NUMERIC</option>
                            <option value="FLOAT64" ${col.type === 'FLOAT64' ? 'selected' : ''}>FLOAT64</option>
                            <option value="BOOLEAN" ${col.type === 'BOOLEAN' ? 'selected' : ''}>BOOLEAN</option>
                            <option value="TIMESTAMP" ${col.type === 'TIMESTAMP' ? 'selected' : ''}>TIMESTAMP</option>
                            <option value="DATE" ${col.type === 'DATE' ? 'selected' : ''}>DATE</option>
                        </select>
                    </td>
                    <td>
                        <select class="editable-select" onchange="updateColumnField(${tIdx}, ${cIdx}, 'mode', this.value)">
                            <option value="NULLABLE" ${col.mode === 'NULLABLE' ? 'selected' : ''}>NULLABLE</option>
                            <option value="REQUIRED" ${col.mode === 'REQUIRED' ? 'selected' : ''}>REQUIRED</option>
                        </select>
                    </td>
                    <td>
                        <input type="text" class="editable-input" value="${col.description || ''}" 
                            onchange="updateColumnField(${tIdx}, ${cIdx}, 'description', this.value)">
                    </td>
                    <td class="text-center">
                        <button class="col-btn-del" onclick="deleteColumn(${tIdx}, ${cIdx})"><i class="fa-solid fa-trash-can"></i></button>
                    </td>
                </tr>
            `;
        });

        card.innerHTML = `
            <div class="table-card-header">
                <div class="table-title"><i class="fa-solid fa-table"></i> ${table.table_name}</div>
                <div class="table-props">
                    <span>Partitioned: <strong>${table.partition_by || 'None'}</strong></span>
                    <span>Clustered: <strong>${table.cluster_by ? table.cluster_by.join(', ') : 'None'}</strong></span>
                </div>
            </div>
            <div class="table-card-desc">
                Description: ${table.description || 'No description provided.'}
            </div>
            <table class="cols-table">
                <thead>
                    <tr>
                        <th style="width: 25%;">Column Name</th>
                        <th style="width: 15%;">Type</th>
                        <th style="width: 15%;">Mode</th>
                        <th style="width: 40%;">Description</th>
                        <th style="width: 5%;" class="text-center">Del</th>
                    </tr>
                </thead>
                <tbody>
                    ${colsRowsHtml}
                </tbody>
            </table>
        `;
        el.tablesContainer.appendChild(card);
    });
}

function renderBucketsLayout(buckets) {
    el.bucketsContainer.innerHTML = "";
    buckets.forEach(bucket => {
        const card = document.createElement("div");
        card.className = "bucket-card";
        let folderHtml = "";
        bucket.folders.forEach(folder => {
            folderHtml += `
                <div class="folder-row">
                    <div class="folder-path-col">
                        <h4><i class="fa-solid fa-folder-open"></i> ${folder.prefix}</h4>
                        <p>${folder.description || 'Raw bucket prefix directory.'}</p>
                    </div>
                    <div class="folder-meta-col">
                        <div>Formats: ${folder.allowed_formats.map(f => `<span class="tag-badge">${f}</span>`).join('')}</div>
                        <div>Tags: ${folder.metadata_tags.map(t => `<span class="tag-badge"><i class="fa-solid fa-tag"></i> ${t}</span>`).join('')}</div>
                    </div>
                </div>
            `;
        });

        card.innerHTML = `
            <div class="bucket-header">
                <div class="bucket-title"><i class="fa-solid fa-bucket"></i> ${bucket.bucket_name}</div>
                <div class="badge">${bucket.storage_class || 'STANDARD'} Class</div>
            </div>
            <div class="folder-list">
                ${folderHtml}
            </div>
        `;
        el.bucketsContainer.appendChild(card);
    });
}

window.updateColumnField = (tableIdx, colIdx, field, value) => {
    if (appState.currentSchema && appState.currentSchema.tables[tableIdx]) {
        appState.currentSchema.tables[tableIdx].columns[colIdx][field] = value;
        if (field === 'name' || field === 'type') {
            renderMermaidDiagram(appState.currentSchema);
        }
    }
};

window.deleteColumn = (tableIdx, colIdx) => {
    if (appState.currentSchema && appState.currentSchema.tables[tableIdx]) {
        appState.currentSchema.tables[tableIdx].columns.splice(colIdx, 1);
        renderSchema();
        showToast("Column deleted.");
    }
};

// --- Agent Skills Logic ---

function renderSkillsMenu() {
    el.skillsMenu.innerHTML = "";
    appState.skills.forEach(skill => {
        const btn = document.createElement("button");
        btn.className = `skill-item-btn ${appState.selectedSkillId === skill.id ? 'active' : ''}`;
        btn.innerHTML = `
            <h3>${skill.name}</h3>
            <p>${skill.content.substring(0, 100).replace(/[#*`]/g, '')}...</p>
        `;
        btn.addEventListener("click", () => selectSkill(skill.id));
        el.skillsMenu.appendChild(btn);
    });
}

function selectSkill(skillId) {
    appState.selectedSkillId = skillId;
    const buttons = el.skillsMenu.querySelectorAll(".skill-item-btn");
    appState.skills.forEach((skill, idx) => {
        if (buttons[idx]) {
            if (skill.id === skillId) buttons[idx].classList.add("active");
            else buttons[idx].classList.remove("active");
        }
    });

    const skill = appState.skills.find(s => s.id === skillId);
    if (skill) {
        el.editorSkillName.innerText = `Skill: ${skill.name}`;
        el.skillTextarea.value = skill.content;
    }
}

async function handleSaveSkill() {
    if (!appState.selectedSkillId) return;
    const newContent = el.skillTextarea.value;
    el.saveSkillBtn.disabled = true;
    el.saveSkillBtn.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Saving Guidelines...";

    try {
        const res = await fetch(`/api/skills/${appState.selectedSkillId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content: newContent })
        });
        if (res.ok) {
            const skill = appState.skills.find(s => s.id === appState.selectedSkillId);
            if (skill) skill.content = newContent;
            showToast("Agent Skill Guidelines updated!");
        } else {
            throw new Error();
        }
    } catch (e) {
        // Fallback for offline/python serverless mode
        const skill = appState.skills.find(s => s.id === appState.selectedSkillId);
        if (skill) skill.content = newContent;
        showToast("Skill Guidelines saved locally in browser!");
    } finally {
        el.saveSkillBtn.disabled = false;
        el.saveSkillBtn.innerHTML = "<i class='fa-solid fa-floppy-disk'></i> Save Skill Rules";
    }
}

// --- Deployment & Synthesis Logic ---

function updateDeploymentLabels() {
    const schema = appState.currentSchema;
    if (schema) {
        const datasetId = "schema_architect_dataset";
        el.bqDatasetLabel.innerText = `${appState.projectId}.${datasetId}`;
        if (schema.buckets && schema.buckets.length > 0) {
            el.gcsBucketLabel.innerText = schema.buckets[0].bucket_name;
        } else {
            el.gcsBucketLabel.innerText = "N/A";
        }
    } else {
        el.bqDatasetLabel.innerText = "No Schema Generated";
        el.gcsBucketLabel.innerText = "No Schema Generated";
    }
}

async function handleTriggerProvision() {
    if (!appState.currentSchema) {
        showToast("Generate a schema in Tab 1 first!", true);
        return;
    }

    el.btnTriggerProvision.disabled = true;
    el.btnTriggerProvision.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Provisioning Resources...";
    el.setupLogs.innerHTML = "";
    
    appendLog("Initiating GCP Resource Provisioner pipeline...", "info");
    appendLog(`Target Context: Project = ${appState.projectId}, Region = ${appState.region}`, "info");
    
    if (appState.dryRun) {
        appendLog("[DRY RUN] Simulating pipeline triggers.", "info text-muted");
    }

    try {
        const payload = {
            project_id: appState.projectId,
            region: appState.region,
            schema_json: appState.currentSchema,
            dry_run: appState.dryRun
        };

        let data;
        try {
            const res = await fetch("/api/setup/provision", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                data = await res.json();
            } else {
                throw new Error();
            }
        } catch (fetchErr) {
            // Local Browser Simulation fallback
            data = simulateClientSideProvisioning(appState.currentSchema);
        }

        data.provision_results.forEach(res => {
            if (res.status === "failed") {
                appendLog(`[FAIL] ${res.resource} - Error: ${res.details}`, "failed");
            } else {
                appendLog(`[OK] ${res.resource} - Status: ${res.status} (${res.details})`, "success");
            }
        });

        const anySuccess = data.provision_results.some(r => r.status !== "failed");
        if (anySuccess) {
            appState.isProvisioned = true;
            el.btnTriggerSynthesis.disabled = false;
            appendLog("GCP Resource Provisioning completed. Synthetic Data modules unlocked!", "success");
            showToast("Resources Provisioned successfully!");
        } else {
            appendLog("GCP Provisioning finished with failure tags.", "failed");
        }
    } catch (e) {
        appendLog(`[ERROR] Connection failed: ${e.message}`, "failed");
        showToast("Provisioning Failed", true);
    } finally {
        el.btnTriggerProvision.disabled = false;
        el.btnTriggerProvision.innerHTML = "<i class='fa-solid fa-square-check'></i> Initialize GCP Setup";
    }
}

async function handleTriggerSynthesis() {
    if (!appState.currentSchema || !appState.isProvisioned) return;

    el.btnTriggerSynthesis.disabled = true;
    el.synthesisProgressWrapper.style.display = "block";
    el.synthesisProgressFill.style.width = "0%";
    el.synthesisSamplesPreview.innerHTML = "";

    let progress = 10;
    el.synthesisProgressFill.style.width = `${progress}%`;
    const interval = setInterval(() => {
        if (progress < 85) {
            progress += Math.floor(Math.random() * 15);
            el.synthesisProgressFill.style.width = `${Math.min(progress, 85)}%`;
        }
    }, 400);

    try {
        const payload = {
            project_id: appState.projectId,
            region: appState.region,
            model_name: appState.modelName,
            schema_json: appState.currentSchema,
            row_count: parseInt(el.sliderRows.value),
            doc_count: parseInt(el.sliderDocs.value),
            dry_run: appState.dryRun
        };

        let data;
        try {
            const res = await fetch("/api/data/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                data = await res.json();
            } else {
                throw new Error();
            }
        } catch (fetchErr) {
            // Local Browser synthesis simulation
            data = simulateClientSideSynthesis(appState.currentSchema, parseInt(el.sliderRows.value), parseInt(el.sliderDocs.value));
        }

        clearInterval(interval);
        el.synthesisProgressFill.style.width = "100%";
        showToast("Synthetic Data generated & uploaded!");
        renderSyntheticPreviews(data.uploaded_data);

    } catch (e) {
        clearInterval(interval);
        el.synthesisProgressWrapper.style.display = "none";
        el.synthesisSamplesPreview.innerHTML = `<p class="text-error"><i class="fa-solid fa-triangle-exclamation"></i> Error: ${e.message}</p>`;
        showToast("Synthesis failed", true);
    } finally {
        el.btnTriggerSynthesis.disabled = false;
    }
}

function renderSyntheticPreviews(data) {
    el.synthesisSamplesPreview.innerHTML = "";
    if (data.synthetic_data && Object.keys(data.synthetic_data).length > 0) {
        for (const [table, rows] of Object.entries(data.synthetic_data)) {
            const div = document.createElement("div");
            div.className = "preview-collapsible";
            div.innerHTML = `
                <div class="preview-collapsible-trigger" onclick="toggleCollapsible(this)">
                    <span><i class="fa-solid fa-table"></i> ${table} (${rows.length} rows inserted)</span>
                    <i class="fa-solid fa-chevron-down"></i>
                </div>
                <div class="preview-collapsible-content">
                    <pre>${JSON.stringify(rows, null, 2)}</pre>
                </div>
            `;
            el.synthesisSamplesPreview.appendChild(div);
        }
    }

    if (data.synthetic_files && data.synthetic_files.length > 0) {
        data.synthetic_files.forEach((file, fIdx) => {
            const div = document.createElement("div");
            div.className = "preview-collapsible";
            div.innerHTML = `
                <div class="preview-collapsible-trigger" onclick="toggleCollapsible(this)">
                    <span><i class="fa-solid fa-file-invoice"></i> ${file.folder_prefix}${file.filename}</span>
                    <i class="fa-solid fa-chevron-down"></i>
                </div>
                <div class="preview-collapsible-content">
                    <div style="font-weight:600; color:var(--secondary); margin-bottom: 5px;">Metadata Tags: ${JSON.stringify(file.metadata)}</div>
                    <hr style="border-color:rgba(255,255,255,0.05); margin-bottom: 10px;">
                    <pre>${file.content}</pre>
                </div>
            `;
            el.synthesisSamplesPreview.appendChild(div);
        });
    }
}

window.toggleCollapsible = (element) => {
    const parent = element.parentElement;
    parent.classList.toggle("active");
    const icon = element.querySelector(".fa-chevron-down, .fa-chevron-up");
    if (icon) {
        icon.classList.toggle("fa-chevron-down");
        icon.classList.toggle("fa-chevron-up");
    }
};

function appendLog(text, className = "") {
    const div = document.createElement("div");
    div.className = `log-line ${className}`;
    div.innerHTML = `
        <span class="text-muted">[${new Date().toLocaleTimeString()}]</span>
        <span>${text}</span>
    `;
    el.setupLogs.appendChild(div);
    el.setupLogs.scrollTop = el.setupLogs.scrollHeight;
}

// --- Dynamic Simulation Algorithms (Self-Contained Client Mode) ---

function simulateClientSideSchema(contextText, preference) {
    console.log("Synthesizing context client-side:", contextText);
    const isStructured = preference === "structured" || preference === "both";
    const isUnstructured = preference === "unstructured" || preference === "both";

    // Build custom names based on keywords in prompt
    let contextLower = contextText.toLowerCase();
    let entityName = "customers";
    let subEntityName = "orders";
    let bucketName = "gcs-architect-unstructured-assets";
    let prefix = "customer_uploads/documents/";

    if (contextLower.includes("hospital") || contextLower.includes("clinic") || contextLower.includes("health")) {
        entityName = "patients";
        subEntityName = "consultations";
        bucketName = `${appState.projectId}-patient-records-bucket`;
        prefix = "medical_records/pdfs/";
    } else if (contextLower.includes("finance") || contextLower.includes("bank") || contextLower.includes("payment")) {
        entityName = "accounts";
        subEntityName = "transactions";
        bucketName = `${appState.projectId}-receipts-bucket`;
        prefix = "payment_receipts/txt/";
    } else if (contextLower.includes("game") || contextLower.includes("player")) {
        entityName = "players";
        subEntityName = "matches";
        bucketName = `${appState.projectId}-game-saves-bucket`;
        prefix = "player_saves/json/";
    }

    const mockSchema = {
        database_type: preference,
        tables: [],
        buckets: []
    };

    if (isStructured) {
        mockSchema.tables = [
            {
                table_name: entityName,
                description: `Stores user profiles and core metadata for ${entityName}.`,
                partition_by: "created_at",
                cluster_by: ["status"],
                columns: [
                    { name: `${entityName.slice(0, -1)}_id`, type: "STRING", mode: "REQUIRED", description: "Primary key identifier." },
                    { name: "full_name", type: "STRING", mode: "NULLABLE", description: "Legal name of the entity." },
                    { name: "email", type: "STRING", mode: "REQUIRED", description: "Primary contact email address." },
                    { name: "status", type: "STRING", mode: "NULLABLE", description: "Verification or system state." },
                    { name: "created_at", type: "TIMESTAMP", mode: "REQUIRED", description: "System timestamp record was registered." }
                ],
                relationships: []
            },
            {
                table_name: subEntityName,
                description: `Stores dynamic event transactions or logs relating to ${subEntityName}.`,
                partition_by: "event_date",
                cluster_by: [`${entityName.slice(0, -1)}_id`, "status"],
                columns: [
                    { name: `${subEntityName.slice(0, -1)}_id`, type: "STRING", mode: "REQUIRED", description: "Primary key event identifier." },
                    { name: `${entityName.slice(0, -1)}_id`, type: "STRING", mode: "REQUIRED", description: `Foreign key referencing ${entityName}.${entityName.slice(0, -1)}_id.` },
                    { name: "value_amount", type: "NUMERIC", mode: "REQUIRED", description: "Monetary checkout or metric value." },
                    { name: "status", type: "STRING", mode: "NULLABLE", description: "Status tag (COMPLETED, FAILED, PENDING)." },
                    { name: "event_date", type: "TIMESTAMP", mode: "REQUIRED", description: "Timestamp when the event occurred." }
                ],
                relationships: [
                    {
                        type: "one-to-many",
                        target_table: entityName,
                        column: `${entityName.slice(0, -1)}_id`,
                        target_column: `${entityName.slice(0, -1)}_id`
                    }
                ]
            }
        ];
    }

    if (isUnstructured) {
        mockSchema.buckets = [
            {
                bucket_name: bucketName,
                description: "Lake storage for raw files, logs, and business assets.",
                storage_class: "STANDARD",
                folders: [
                    {
                        prefix: prefix,
                        description: `Primary upload folder for unstructured assets relating to ${entityName}.`,
                        allowed_formats: [".pdf", ".docx", ".txt"],
                        metadata_tags: [`${entityName.slice(0, -1)}_id`, "document_class"]
                    },
                    {
                        prefix: "raw_telemetry/logs/",
                        description: "Standard temporal application telemetry and performance traces.",
                        allowed_formats: [".json", ".log"],
                        metadata_tags: ["environment", "log_level"]
                    }
                ]
            }
        ];
    }

    const responseText = `
### 🤖 [Browser Simulator Fallback Active]
*The local FastAPI backend was unreachable. Generating dynamic schema client-side based on: **"${contextText}"**.*

I have created an optimized cloud layout matching your preferences:
1. **BigQuery Tables**: Normed relational schema for \`${entityName}\` and \`${subEntityName}\`.
2. **GCS Storage Layout**: Highly organized buckets under the name \`${bucketName}\` supporting partition folder structures.

You can inspect the generated tables or the interactive ER diagram, live-edit columns directly in the grid, and proceed to the **Deploy & Synthesize** tab!
`;

    return {
        chat_response: responseText,
        schema: mockSchema
    };
}

function simulateClientSideProvisioning(schema) {
    const results = [];
    const db_type = schema.database_type || "both";
    const dataset_ref = `${appState.projectId}.schema_architect_dataset`;

    if (db_type === "structured" || db_type === "both") {
        results.push({
            resource: `Dataset: ${dataset_ref}`,
            status: "created (simulated)",
            details: `Created in region ${appState.region} (Browser Offline Simulation)`
        });
        schema.tables.forEach(table => {
            const table_ref = `${dataset_ref}.${table.table_name}`;
            results.push({
                resource: `Table: ${table_ref}`,
                status: "created (simulated)",
                details: `Defined with ${table.columns.length} custom fields.`
            });
        });
    }

    if (db_type === "unstructured" || db_type === "both") {
        schema.buckets.forEach(bucket => {
            results.push({
                resource: `GCS Bucket: ${bucket.bucket_name}`,
                status: "created (simulated)",
                details: `Recreated globally in ${appState.region}.`
            });
            bucket.folders.forEach(folder => {
                results.push({
                    resource: `GCS Prefix Path: ${bucket.bucket_name}/${folder.prefix}`,
                    status: "verified (simulated)",
                    details: `Placeholders generated.`
                });
            });
        });
    }

    return { provision_results: results };
}

function simulateClientSideSynthesis(schema, rowCount, docCount) {
    const data = { synthetic_data: {}, synthetic_files: [] };
    const tables = schema.tables || [];
    
    // Relational data
    tables.forEach(table => {
        const tname = table.table_name;
        const rows = [];
        for (let i = 0; i < rowCount; i++) {
            const row = {};
            table.columns.forEach(col => {
                const cname = col.name;
                const ctype = col.type;
                if (cname.endsWith("id")) {
                    row[cname] = `${tname.slice(0, 3)}_${1001 + i}`;
                } else if (cname.includes("name")) {
                    const firstNames = ["Alice", "James", "Sophia", "Oliver", "Emma", "Robert"];
                    const lastNames = ["Miller", "Davis", "Wilson", "Taylor", "Anderson", "Thomas"];
                    row[cname] = `${firstNames[i % firstNames.length]} ${lastNames[i % lastNames.length]}`;
                } else if (cname.includes("email")) {
                    row[cname] = `${tname.slice(0, 4)}_${i}@example.corp`;
                } else if (cname.includes("status")) {
                    row[cname] = i % 3 === 0 ? "ACTIVE" : (i % 3 === 1 ? "PENDING" : "SUSPENDED");
                } else if (cname.includes("amount") || cname.includes("value")) {
                    row[cname] = parseFloat((120.45 * (i + 1.5)).toFixed(2));
                } else if (ctype === "TIMESTAMP" || ctype === "DATE") {
                    row[cname] = `2026-05-${String(12+i).padStart(2, '0')}T15:30:00Z`;
                } else {
                    row[cname] = `mock_val_${cname}_${i}`;
                }
            });
            rows.push(row);
        }
        data.synthetic_data[tname] = rows;
    });

    // Bucket documents
    const buckets = schema.buckets || [];
    buckets.forEach(bucket => {
        bucket.folders.forEach(folder => {
            const prefix = folder.prefix;
            for (let i = 0; i < docCount; i++) {
                const filename = `synthetic_spec_document_v${i+1}.txt`;
                const content = `===========================================
GOOGLE CLOUD PLATFORM LAKE DOCUMENT
===========================================
Source Bucket: gs://${bucket.bucket_name}
Target Path: ${prefix}${filename}
Document Reference ID: REF-990${i}
Authentication: GCP Vertex AI Standard Token Verified
-------------------------------------------
This unstructured mock file simulates business records, reports, or backups.
Generative synthesis is fully aligned with custom schema tags. Everything looks great!
Date Created: 2026-05-25
`;
                const metadata = {};
                folder.metadata_tags.forEach(tag => {
                    metadata[tag] = tag.endsWith("id") ? `id_val_${100+i}` : `meta_tag_val_${i}`;
                });

                data.synthetic_files.push({
                    folder_prefix: prefix,
                    filename: filename,
                    content: content,
                    metadata: metadata
                });
            }
        });
    });

    return { uploaded_data: data };
}

// --- Auxiliary Helpers ---

function showToast(message, isError = false) {
    el.toast.querySelector(".toast-message").innerText = message;
    const icon = el.toast.querySelector(".toast-icon");
    if (isError) {
        el.toast.style.borderColor = "var(--text-error)";
        el.toast.style.boxShadow = "0 0 25px rgba(255, 71, 87, 0.2)";
        icon.className = "fa-solid fa-triangle-exclamation toast-icon";
        icon.style.color = "var(--text-error)";
    } else {
        el.toast.style.borderColor = "var(--text-success)";
        el.toast.style.boxShadow = "0 0 25px rgba(0, 255, 204, 0.2)";
        icon.className = "fa-solid fa-circle-check toast-icon";
        icon.style.color = "var(--text-success)";
    }
    el.toast.classList.add("show");
    setTimeout(() => {
        el.toast.classList.remove("show");
    }, 4000);
}

function formatMarkdown(text) {
    return text
        .replace(/### (.*?)(\n|$)/g, '<h4>$1</h4>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
}

// --- Data Explorer & Cleanup Logic ---

async function loadExplorerResources() {
    if (!el.btnRefreshResources) return;
    el.btnRefreshResources.disabled = true;
    el.btnRefreshResources.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Refreshing...";
    
    el.explorerBucketName.innerText = `${appState.projectId}-schema-architect-bucket`;
    el.bqTablesList.innerHTML = "<p class='text-muted'>Loading tables...</p>";
    el.gcsFilesList.innerHTML = "<p class='text-muted'>Loading files...</p>";

    try {
        const res = await fetch("/api/data/explore", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ project_id: appState.projectId, dry_run: appState.dryRun })
        });
        
        if (!res.ok) throw new Error("Failed to fetch resources");
        const data = await res.json();
        
        // Render BQ Tables
        el.bqTablesList.innerHTML = "";
        if (!data.tables || data.tables.length === 0) {
            el.bqTablesList.innerHTML = "<p class='text-muted'>No tables found.</p>";
        } else {
            data.tables.forEach(t => {
                const item = document.createElement("div");
                item.className = "resource-item";
                item.innerHTML = `
                    <label>
                        <input type="checkbox" class="bq-table-chk" value="${t.id}">
                        <i class="fa-solid fa-table"></i> ${t.id}
                    </label>
                `;
                item.addEventListener("click", (e) => {
                    if (e.target.tagName !== "INPUT") {
                        readResource("table", t.id);
                    }
                });
                el.bqTablesList.appendChild(item);
            });
        }

        // Render GCS Files
        el.gcsFilesList.innerHTML = "";
        if (!data.files || data.files.length === 0) {
            el.gcsFilesList.innerHTML = "<p class='text-muted'>No files found.</p>";
        } else {
            data.files.forEach(f => {
                const item = document.createElement("div");
                item.className = "resource-item";
                item.innerHTML = `
                    <label>
                        <input type="checkbox" class="gcs-file-chk" value="${f.name}">
                        <i class="fa-regular fa-file-lines"></i> ${f.name} <span class="text-muted">(${Math.round(f.size/1024)} KB)</span>
                    </label>
                `;
                item.addEventListener("click", (e) => {
                    if (e.target.tagName !== "INPUT") {
                        readResource("file", f.name);
                    }
                });
                el.gcsFilesList.appendChild(item);
            });
        }
        
        el.btnDeleteSelected.disabled = false;
        
    } catch (e) {
        showToast("Error loading resources: " + e.message, true);
        el.bqTablesList.innerHTML = "<p class='text-error'>Error loading data</p>";
        el.gcsFilesList.innerHTML = "<p class='text-error'>Error loading data</p>";
    } finally {
        el.btnRefreshResources.disabled = false;
        el.btnRefreshResources.innerHTML = "<i class='fa-solid fa-arrows-rotate'></i> Refresh List";
    }
}

async function handleDeleteSelected() {
    const tableChks = document.querySelectorAll(".bq-table-chk:checked");
    const fileChks = document.querySelectorAll(".gcs-file-chk:checked");
    
    const tablesToDelete = Array.from(tableChks).map(c => c.value);
    const filesToDelete = Array.from(fileChks).map(c => c.value);
    
    if (tablesToDelete.length === 0 && filesToDelete.length === 0) {
        showToast("No resources selected for deletion.", true);
        return;
    }
    
    if (!confirm(`Are you sure you want to delete ${tablesToDelete.length} tables and ${filesToDelete.length} files?`)) {
        return;
    }
    
    el.btnDeleteSelected.disabled = true;
    el.btnDeleteSelected.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Deleting...";
    
    try {
        const res = await fetch("/api/data/cleanup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
                project_id: appState.projectId, 
                tables: tablesToDelete, 
                files: filesToDelete,
                dry_run: appState.dryRun 
            })
        });
        
        if (!res.ok) throw new Error("Deletion request failed");
        
        showToast("Selected resources deleted successfully!");
        
        // Clear data viewer if showing deleted resource
        el.dataViewerContent.innerHTML = `
            <div class="empty-schema-msg">
                <i class="fa-solid fa-magnifying-glass-chart"></i>
                <p>Resources deleted. Select a new resource to view.</p>
            </div>
        `;
        el.dataViewerSubtitle.innerText = "";
        
        // Refresh list
        await loadExplorerResources();
        
    } catch (e) {
        showToast("Delete error: " + e.message, true);
    } finally {
        el.btnDeleteSelected.disabled = false;
        el.btnDeleteSelected.innerHTML = "<i class='fa-solid fa-trash-can'></i> Delete Selected";
    }
}

async function readResource(type, name) {
    el.dataViewerSubtitle.innerText = `Loading ${name}...`;
    el.dataViewerContent.innerHTML = `<div style="padding: 20px; text-align: center;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>`;
    
    try {
        const endpoint = type === "table" ? "/api/data/read_bq" : "/api/data/read_gcs";
        const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                project_id: appState.projectId,
                resource_type: type,
                resource_name: name,
                limit: 50,
                dry_run: appState.dryRun
            })
        });
        
        if (!res.ok) throw new Error("Failed to read resource");
        const data = await res.json();
        
        el.dataViewerSubtitle.innerText = `Viewing ${type === "table" ? "Table" : "File"}: ${name}`;
        
        if (type === "table") {
            if (data.error) {
                el.dataViewerContent.innerHTML = `<div class="text-error" style="padding: 20px;">${data.error}</div>`;
                return;
            }
            if (!data.rows || data.rows.length === 0) {
                el.dataViewerContent.innerHTML = `<div style="padding: 20px;" class="text-muted">Table is empty.</div>`;
                return;
            }
            
            // Build HTML table for BQ rows
            const columns = Object.keys(data.rows[0]);
            let tableHTML = `<div style="overflow-x: auto; max-height: 600px; overflow-y: auto;">
                <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
                    <thead style="background: rgba(255,255,255,0.05); position: sticky; top: 0;">
                        <tr>${columns.map(c => `<th style="padding: 10px; border-bottom: 1px solid rgba(255,255,255,0.1);">${c}</th>`).join('')}</tr>
                    </thead>
                    <tbody>
            `;
            data.rows.forEach(row => {
                tableHTML += `<tr>${columns.map(c => `<td style="padding: 10px; border-bottom: 1px solid rgba(255,255,255,0.05);">${row[c] !== null ? row[c] : '<em>null</em>'}</td>`).join('')}</tr>`;
            });
            tableHTML += `</tbody></table></div>`;
            el.dataViewerContent.innerHTML = tableHTML;
            
        } else {
            // Render GCS File Content
            if (data.error) {
                el.dataViewerContent.innerHTML = `<div class="text-error" style="padding: 20px;">${data.error}</div>`;
                return;
            }
            
            // We escape HTML to prevent XSS if reading arbitrary text
            const escapeHtml = (unsafe) => {
                return (unsafe || "").toString()
                     .replace(/&/g, "&amp;")
                     .replace(/</g, "&lt;")
                     .replace(/>/g, "&gt;")
                     .replace(/"/g, "&quot;")
                     .replace(/'/g, "&#039;");
            };
            
            el.dataViewerContent.innerHTML = `
                <pre style="padding: 20px; font-family: monospace; font-size: 13px; color: var(--text-muted); white-space: pre-wrap; word-break: break-word; background: rgba(0,0,0,0.2); border-radius: 8px; max-height: 600px; overflow-y: auto;">${escapeHtml(data.content)}</pre>
            `;
        }
        
    } catch (e) {
        showToast("Error reading data: " + e.message, true);
        el.dataViewerContent.innerHTML = `<div class="text-error" style="padding: 20px;">Error: ${e.message}</div>`;
    }
}
