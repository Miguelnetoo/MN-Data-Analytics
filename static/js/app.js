
const fileInput = document.getElementById("csvFile");
const fileName = document.getElementById("fileName");
const uploadButton = document.getElementById("uploadButton");
const uploadMessage = document.getElementById("uploadMessage");
const dashboard = document.getElementById("dashboard");

// Controles de tratamento
const removeDuplicatesButton = document.getElementById("removeDuplicates");
const removeEmptyRowsButton = document.getElementById("removeEmptyRows");
const trimTextButton = document.getElementById("trimText");
const fillMissingButton = document.getElementById("fillMissing");
const resetDataButton = document.getElementById("resetData");
const downloadDataButton = document.getElementById("downloadData");

const cleanColumn = document.getElementById("cleanColumn");
const fillStrategy = document.getElementById("fillStrategy");
const cleaningMessage = document.getElementById("cleaningMessage");

let selectedFile = null;


// =====================================================
// SELEÇÃO DO ARQUIVO
// =====================================================

fileInput.addEventListener("change", () => {
    selectedFile = fileInput.files[0] || null;

    fileName.textContent = selectedFile
        ? selectedFile.name
        : "Nenhum arquivo selecionado";

    uploadButton.disabled = !selectedFile;
});


// =====================================================
// MENSAGENS
// =====================================================

function showMessage(message, error = false) {
    uploadMessage.textContent = message;
    uploadMessage.className = error
        ? "message error"
        : "message";
}

function showCleaningMessage(message, error = false) {
    if (!cleaningMessage) return;

    cleaningMessage.textContent = message;
    cleaningMessage.className = error
        ? "message error"
        : "message";
}


// =====================================================
// REQUISIÇÕES À API
// =====================================================

async function apiRequest(url, options = {}) {
    const response = await fetch(url, options);

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Não foi possível interpretar a resposta do servidor.");
    }

    if (!response.ok) {
        throw new Error(data.error || "Erro na operação.");
    }

    return data;
}


// =====================================================
// UPLOAD
// =====================================================

uploadButton.addEventListener("click", async () => {
    if (!selectedFile) return;

    const formData = new FormData();
    formData.append("file", selectedFile);

    uploadButton.disabled = true;
    showMessage("Enviando e analisando arquivo...");

    try {
        const result = await apiRequest("/api/upload", {
            method: "POST",
            body: formData
        });

        renderDashboard(result);

        showMessage(result.message || "Arquivo enviado com sucesso.");
        showCleaningMessage("");

    } catch (error) {
        showMessage(error.message, true);

    } finally {
        uploadButton.disabled = false;
    }
});


// =====================================================
// ATUALIZAÇÃO DO DASHBOARD
// =====================================================

function renderDashboard(data) {
    const analysis = data.analysis;
    const preview = data.preview;

    dashboard.classList.remove("hidden");

    document.getElementById("totalRows").textContent =
        analysis.total_rows;

    document.getElementById("totalColumns").textContent =
        analysis.total_columns;

    document.getElementById("missingValues").textContent =
        analysis.total_missing;

    document.getElementById("duplicatedRows").textContent =
        analysis.total_duplicates;

    document.getElementById("fileInfo").textContent =
        `${preview.total} registros encontrados`;

    renderPreview(preview);
    renderStatistics(preview);
    renderCharts(preview);
    renderInsights(preview, analysis);
    renderInterpretation(preview, analysis);
    populateCleanColumns(preview);
}


// =====================================================
// PREENCHE O SELECT DE COLUNAS
// =====================================================

function populateCleanColumns(preview) {
    if (!cleanColumn) return;

    const previousValue = cleanColumn.value;

    cleanColumn.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Selecione uma coluna";

    cleanColumn.appendChild(defaultOption);

    preview.columns.forEach(column => {
        const option = document.createElement("option");

        option.value = column;
        option.textContent = column;

        cleanColumn.appendChild(option);
    });

    if (preview.columns.includes(previousValue)) {
        cleanColumn.value = previousValue;
    }
}


// =====================================================
// TABELA DE PRÉVIA
// =====================================================

function renderPreview(preview) {
    const head = document.getElementById("previewHead");
    const body = document.getElementById("previewBody");

    head.replaceChildren();
    body.replaceChildren();

    const headerRow = document.createElement("tr");

    preview.columns.forEach(column => {
        const th = document.createElement("th");
        th.textContent = column;
        headerRow.appendChild(th);
    });

    head.appendChild(headerRow);

    preview.rows.forEach(row => {
        const tr = document.createElement("tr");

        preview.columns.forEach(column => {
            const td = document.createElement("td");
            const value = row[column];

            td.textContent =
                value === null || value === undefined ? "—" : value;

            tr.appendChild(td);
        });

        body.appendChild(tr);
    });
}


// =====================================================
// IDENTIFICA COLUNAS NUMÉRICAS
// =====================================================

function getNumericColumns(preview) {
    return preview.columns.filter(column => {
        return preview.rows.some(row =>
            typeof row[column] === "number" &&
            Number.isFinite(row[column])
        );
    });
}


// =====================================================
// FORMATAÇÃO E CONVERSÃO NUMÉRICA
// =====================================================

function formatNumber(value) {
    return Number(value).toLocaleString("pt-BR", {
        maximumFractionDigits: 2
    });
}

function convertToNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }

    let text = String(value).trim();

    if (!text) return null;

    if (text.includes(",")) {
        text = text.replace(/\./g, "").replace(",", ".");
    }

    const number = Number(text);

    return Number.isFinite(number) ? number : null;
}


// =====================================================
// ESTATÍSTICAS
// =====================================================

function renderStatistics(preview) {
    const table = document.getElementById("statisticsTable");

    if (!table) return;

    table.replaceChildren();

    if (
        !preview ||
        !Array.isArray(preview.rows) ||
        preview.rows.length === 0
    ) {
        table.innerHTML = `
            <tr>
                <td colspan="6">Nenhum dado disponível.</td>
            </tr>
        `;
        return;
    }

    const columns = preview.columns;
    const rows = preview.rows;

    let foundNumericColumn = false;

    columns.forEach(column => {
        const originalValues = rows
            .map(row => row[column])
            .filter(value =>
                value !== null &&
                value !== undefined &&
                String(value).trim() !== ""
            );

        if (originalValues.length === 0) return;

        const values = originalValues.map(convertToNumber);

        if (values.some(value => value === null)) return;

        foundNumericColumn = true;

        const sorted = [...values].sort((a, b) => a - b);

        const sum = values.reduce(
            (total, value) => total + value,
            0
        );

        const mean = sum / values.length;

        const middle = Math.floor(sorted.length / 2);

        const median = sorted.length % 2 === 0
            ? (sorted[middle - 1] + sorted[middle]) / 2
            : sorted[middle];

        const min = sorted[0];
        const max = sorted[sorted.length - 1];

        const format = value =>
            value.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

        const tr = document.createElement("tr");

        [
            column,
            format(mean),
            format(median),
            format(sum),
            format(min),
            format(max)
        ].forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            tr.appendChild(td);
        });

        table.appendChild(tr);
    });

    if (!foundNumericColumn) {
        table.innerHTML = `
            <tr>
                <td colspan="6">
                    Nenhuma coluna numérica encontrada.
                </td>
            </tr>
        `;
    }
}


// =====================================================
// GRÁFICOS
// =====================================================


// =====================================================
// IDENTIFICA COLUNAS DE DATA
// =====================================================

function parseDate(value) {
    if (!value) return null;

    const text = String(value).trim();

    // Formato brasileiro: DD/MM/AAAA
    const brazilian = text.match(
        /^(\d{2})\/(\d{2})\/(\d{4})$/
    );

    if (brazilian) {
        const date = new Date(
            Number(brazilian[3]),
            Number(brazilian[2]) - 1,
            Number(brazilian[1])
        );

        return Number.isNaN(date.getTime()) ? null : date;
    }

    // Formato ISO: AAAA-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
        const date = new Date(text);

        return Number.isNaN(date.getTime()) ? null : date;
    }

    return null;
}


function getDateColumns(preview) {
    return preview.columns.filter(column => {
        const name = column.toLowerCase();

        const looksLikeDate =
            /data|date|dia|m[eê]s|ano|per[ií]odo/.test(name);

        const values = preview.rows
            .map(row => row[column])
            .filter(value => value !== null && value !== undefined && value !== "");

        if (values.length < 2) return false;

        const validDates = values.filter(
            value => parseDate(value) !== null
        ).length;

        return validDates / values.length >= 0.7 &&
            (looksLikeDate || validDates / values.length >= 0.9);
    });
}


// =====================================================
// IDENTIFICA COLUNAS NUMÉRICAS ÚTEIS
// =====================================================

function getUsefulNumericColumns(preview) {
    const identifiers = [
        "id", "codigo", "código", "cpf", "cnpj",
        "cep", "uuid", "matricula", "matrícula",
        "protocolo", "telefone"
    ];

    return preview.columns.filter(column => {
        const normalized = column
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        if (identifiers.some(id =>
            normalized === id ||
            normalized.startsWith(id + "_")
        )) {
            return false;
        }

        const values = preview.rows
            .map(row => row[column])
            .filter(value =>
                value !== null &&
                value !== undefined &&
                value !== ""
            );

        return values.length >= 2 &&
            values.every(value => convertToNumber(value) !== null);
    });
}


// =====================================================
// IDENTIFICA COLUNAS CATEGÓRICAS
// =====================================================

function getCategoricalColumns(preview, dateColumns) {
    return preview.columns.filter(column => {
        if (dateColumns.includes(column)) return false;

        const values = preview.rows
            .map(row => row[column])
            .filter(value =>
                value !== null &&
                value !== undefined &&
                String(value).trim() !== ""
            );

        if (values.length < 2) return false;

        const numeric = values.every(
            value => convertToNumber(value) !== null
        );

        if (numeric) return false;

        const uniqueCount = new Set(
            values.map(value => String(value).trim())
        ).size;

        return uniqueCount >= 2 && uniqueCount <= 20;
    });
}


// =====================================================
// CONTAGEM DE CATEGORIAS
// =====================================================

function getCategoryCounts(preview, column) {
    const counts = {};

    preview.rows.forEach(row => {
        const value = row[column];

        if (
            value === null ||
            value === undefined ||
            String(value).trim() === ""
        ) {
            return;
        }

        const label = String(value).trim();

        counts[label] = (counts[label] || 0) + 1;
    });

    return counts;
}


// =====================================================
// GRÁFICO TEMPORAL
// =====================================================

function createTemporalChart(
    container,
    preview,
    dateColumn,
    numericColumn
) {
    const grouped = {};

    preview.rows.forEach(row => {
        const date = parseDate(row[dateColumn]);
        const value = convertToNumber(row[numericColumn]);

        if (!date || value === null) return;

        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

        grouped[key] = (grouped[key] || 0) + value;
    });

    const dates = Object.keys(grouped).sort();

    if (dates.length < 2) return false;

    createChartCard(
        container,
        `${numericColumn} ao longo do tempo`,
        `Evolução por ${dateColumn}`,
        {
            data: [{
                x: dates,
                y: dates.map(date => grouped[date]),
                type: "scatter",
                mode: "lines+markers",
                hovertemplate: "%{x}<br>Valor: %{y:,.2f}<extra></extra>",
                line: { color: "#39ff88", width: 3 },
                marker: { color: "#39ff88" }
            }],
            layout: {
                xaxis: { title: dateColumn },
                yaxis: { title: numericColumn }
            }
        }
    );

    return true;
}


// =====================================================
// GRÁFICO DE DISPERSÃO
// =====================================================

function createScatterChart(container, preview, xColumn, yColumn) {
    const xValues = [];
    const yValues = [];
    const labels = [];

    // Usa uma coluna categórica como identificação, quando disponível.
    const dateColumns = getDateColumns(preview);
    const categoryColumn = getCategoricalColumns(preview, dateColumns)[0];

    preview.rows.forEach((row, index) => {
        const x = convertToNumber(row[xColumn]);
        const y = convertToNumber(row[yColumn]);

        if (x === null || y === null) return;

        xValues.push(x);
        yValues.push(y);

        const label = categoryColumn && row[categoryColumn] !== null &&
            row[categoryColumn] !== undefined
            ? String(row[categoryColumn])
            : `Registro ${index + 1}`;

        labels.push(label);
    });

    if (xValues.length < 3) return false;

    createChartCard(
        container,
        `${xColumn} × ${yColumn}`,
        "Relacionamento entre variáveis. Passe o mouse sobre os pontos para ver os registros.",
        {
            data: [{
                x: xValues,
                y: yValues,
                customdata: labels,
                type: "scatter",
                mode: "markers",
                marker: {
                    color: "#39ff88",
                    size: 9,
                    opacity: 0.8,
                    line: { color: "#b5ffd2", width: 1 }
                },
                hovertemplate:
                    "<b>%{customdata}</b><br>" +
                    `${xColumn}: %{x:,.2f}<br>` +
                    `${yColumn}: %{y:,.2f}` +
                    "<extra></extra>"
            }],
            layout: {
                xaxis: { title: xColumn },
                yaxis: { title: yColumn },
                hovermode: "closest"
            }
        }
    );

    return true;
}


// =====================================================
// SELEÇÃO INTELIGENTE DOS GRÁFICOS
// =====================================================

function getOptimalHistogramBins(values) {
    if (values.length < 2) return 1;

    const sorted = [...values].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];

    if (min === max) return 1;

    const percentile = (p) => {
        const position = (sorted.length - 1) * p;
        const lower = Math.floor(position);
        const upper = Math.ceil(position);

        if (lower === upper) return sorted[lower];

        return sorted[lower] +
            (sorted[upper] - sorted[lower]) * (position - lower);
    };

    const iqr = percentile(0.75) - percentile(0.25);
    const fdWidth = 2 * iqr / Math.cbrt(sorted.length);

    let bins = fdWidth > 0
        ? Math.ceil((max - min) / fdWidth)
        : Math.ceil(Math.sqrt(values.length));

    // Evita histogramas com barras demais ou de menos.
    return Math.max(5, Math.min(20, bins));
}


function getCategoryPriority(column) {
    const name = column.toLowerCase().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

    const priorities = [
        "categoria", "produto", "vendedor", "cidade",
        "estado", "departamento", "regiao", "status",
        "tipo", "segmento"
    ];

    const index = priorities.findIndex(term => name.includes(term));

    return index === -1 ? priorities.length : index;
}


function getBestCategoryColumns(preview, dateColumns) {
    return getCategoricalColumns(preview, dateColumns)
        .map(column => {
            const counts = getCategoryCounts(preview, column);
            const labels = Object.keys(counts);
            const total = Object.values(counts)
                .reduce((sum, value) => sum + value, 0);

            return {
                column,
                count: labels.length,
                priority: getCategoryPriority(column),
                total
            };
        })
        .filter(item => item.count >= 2 && item.total >= 3)
        .sort((a, b) =>
            a.priority - b.priority ||
            a.count - b.count
        )
        .slice(0, 2)
        .map(item => item.column);
}


function renderCharts(preview) {
    const container = document.getElementById("chartsContainer");

    container.replaceChildren();

    if (typeof Plotly === "undefined") {
        showEmptyCharts("Biblioteca de gráficos não carregada.");
        return;
    }

    if (!preview || !Array.isArray(preview.rows) || preview.rows.length < 2) {
        showEmptyCharts("Não existem registros suficientes para gerar gráficos.");
        return;
    }

    const numericColumns = getUsefulNumericColumns(preview);
    const dateColumns = getDateColumns(preview);
    const categoricalColumns = getBestCategoryColumns(preview, dateColumns);

    let chartCount = 0;
    const MAX_CHARTS = 5;

    // 1. Série temporal: só aparece quando há datas distintas suficientes.
    if (dateColumns.length > 0 && numericColumns.length > 0) {
        const success = createTemporalChart(
            container,
            preview,
            dateColumns[0],
            numericColumns[0]
        );

        if (success) chartCount++;
    }

    // 2. Dispersão: evita pares com valores praticamente constantes.
    if (chartCount < MAX_CHARTS && numericColumns.length >= 2) {
        const pair = numericColumns.slice(0, 5).flatMap((xColumn, index, list) =>
            list.slice(index + 1).map(yColumn => ({ xColumn, yColumn }))
        ).find(({ xColumn, yColumn }) => {
            const x = preview.rows.map(row => convertToNumber(row[xColumn]))
                .filter(value => value !== null);
            const y = preview.rows.map(row => convertToNumber(row[yColumn]))
                .filter(value => value !== null);

            return new Set(x).size >= 3 && new Set(y).size >= 3;
        });

        if (pair) {
            const success = createScatterChart(
                container,
                preview,
                pair.xColumn,
                pair.yColumn
            );

            if (success) chartCount++;
        }
    }

    // 3. Histogramas: intervalos definidos automaticamente.
    for (const column of numericColumns.slice(0, 2)) {
        if (chartCount >= MAX_CHARTS) break;

        const values = preview.rows
            .map(row => convertToNumber(row[column]))
            .filter(value => value !== null);

        if (values.length < 5 || new Set(values).size < 3) continue;

        createChartCard(
            container,
            `Distribuição de ${column}`,
            `Histograma de frequência · ${values.length} valores válidos`,
            {
                data: [{
                    x: values,
                    type: "histogram",
                    nbinsx: getOptimalHistogramBins(values),
                    marker: { color: "#39ff88" },
                    hovertemplate:
                        "Faixa: %{x}<br>" +
                        "Frequência: %{y}<extra></extra>"
                }],
                layout: {
                    xaxis: { title: column },
                    yaxis: { title: "Frequência" },
                    bargap: 0.08
                }
            }
        );

        chartCount++;
    }

    // 4. Categorias: rosca com percentuais ou barras ordenadas.
    for (const column of categoricalColumns) {
        if (chartCount >= MAX_CHARTS) break;

        const counts = getCategoryCounts(preview, column);

        let entries = Object.entries(counts)
            .sort((a, b) => b[1] - a[1]);

        if (entries.length < 2) continue;

        if (entries.length <= 6) {
            const labels = entries.map(item => item[0]);
            const frequencies = entries.map(item => item[1]);

            createChartCard(
                container,
                `Participação por ${column}`,
                "Quantidade e percentual de registros por categoria",
                {
                    data: [{
                        labels,
                        values: frequencies,
                        type: "pie",
                        hole: 0.55,
                        sort: false,
                        textinfo: "label+percent",
                        textposition: "outside",
                        marker: {
                            colors: [
                                "#39ff88", "#20b879", "#148a5a",
                                "#8ae6b5", "#a4bfae", "#527c66"
                            ]
                        },
                        hovertemplate:
                            "<b>%{label}</b><br>" +
                            "Registros: %{value}<br>" +
                            "Participação: %{percent}" +
                            "<extra></extra>"
                    }],
                    layout: {
                        showlegend: true,
                        uniformtext: { minsize: 10, mode: "hide" }
                    }
                }
            );
        } else {
            // Exibe os 10 maiores e reúne o restante em "Outros".
            const topEntries = entries.slice(0, 10);
            const remaining = entries.slice(10);
            const otherTotal = remaining.reduce(
                (sum, item) => sum + item[1],
                0
            );

            if (otherTotal > 0) {
                topEntries.push(["Outros", otherTotal]);
            }

            const labels = topEntries.map(item => item[0]);
            const frequencies = topEntries.map(item => item[1]);

            createChartCard(
                container,
                `Comparação por ${column}`,
                "Categorias com maior número de registros, em ordem decrescente",
                {
                    data: [{
                        x: frequencies,
                        y: labels,
                        type: "bar",
                        orientation: "h",
                        marker: { color: "#39ff88" },
                        hovertemplate:
                            "<b>%{y}</b><br>" +
                            "Registros: %{x}<extra></extra>"
                    }],
                    layout: {
                        xaxis: { title: "Quantidade de registros" },
                        yaxis: {
                            title: column,
                            autorange: "reversed"
                        },
                        margin: { l: 100, r: 20, b: 50, t: 20 }
                    }
                }
            );
        }

        chartCount++;
    }

    // 5. Boxplot apenas quando existem possíveis valores atípicos.
    if (chartCount < MAX_CHARTS) {
        const columnWithOutliers = numericColumns.find(column => {
            const values = preview.rows
                .map(row => convertToNumber(row[column]))
                .filter(value => value !== null)
                .sort((a, b) => a - b);

            if (values.length < 8) return false;

            const q1 = values[Math.floor((values.length - 1) * 0.25)];
            const q3 = values[Math.floor((values.length - 1) * 0.75)];
            const iqr = q3 - q1;

            if (iqr === 0) return false;

            const lowerLimit = q1 - 1.5 * iqr;
            const upperLimit = q3 + 1.5 * iqr;

            return values.some(value =>
                value < lowerLimit || value > upperLimit
            );
        });

        if (columnWithOutliers) {
            const values = preview.rows
                .map(row => convertToNumber(row[columnWithOutliers]))
                .filter(value => value !== null);

            createChartCard(
                container,
                `Possíveis valores atípicos: ${columnWithOutliers}`,
                "Boxplot para observar mediana, dispersão e valores extremos",
                {
                    data: [{
                        y: values,
                        type: "box",
                        marker: { color: "#39ff88" },
                        line: { color: "#39ff88" },
                        boxpoints: "outliers",
                        hovertemplate:
                            `${columnWithOutliers}: %{y:,.2f}` +
                            "<extra></extra>"
                    }],
                    layout: {
                        yaxis: { title: columnWithOutliers }
                    }
                }
            );

            chartCount++;
        }
    }

    if (chartCount === 0) {
        showEmptyCharts(
            "Não existem dados variados o suficiente para gerar gráficos adequados."
        );
    }
}


// =====================================================
// CARTÃO DO GRÁFICO
// =====================================================

function createChartCard(container, title, subtitle, chartConfig) {
    const card = document.createElement("div");
    card.className = "chart-card";

    const heading = document.createElement("h3");
    heading.textContent = title;
    heading.style.color = "#39ff88";
    heading.style.padding = "12px";

    const description = document.createElement("p");
    description.textContent = subtitle;
    description.style.color = "#89958d";
    description.style.fontSize = "12px";
    description.style.padding = "0 12px";

    const chart = document.createElement("div");
    chart.className = "chart";

    card.appendChild(heading);
    card.appendChild(description);
    card.appendChild(chart);

    container.appendChild(card);

    Plotly.newPlot(
        chart,
        chartConfig.data,
        {
            paper_bgcolor: "#151d18",
            plot_bgcolor: "#151d18",
            font: { color: "#f1f5f2" },
            margin: { t: 20, r: 20, b: 55, l: 50 },
            ...chartConfig.layout
        },
        {
            responsive: true,
            displayModeBar: false
        }
    );
}


// =====================================================
// MENSAGEM SEM GRÁFICOS
// =====================================================

function showEmptyCharts(message) {
    const container = document.getElementById("chartsContainer");

    const paragraph = document.createElement("p");
    paragraph.className = "empty-charts";
    paragraph.textContent = message;

    container.appendChild(paragraph);
}



// =====================================================
// INSIGHTS AUTOMÁTICOS DOS DADOS
// =====================================================

function createInsightCard(title, value, description, icon) {
    const card = document.createElement("article");
    card.className = "insight-card";
    card.style.cssText = [
        "background:#101512",
        "border:1px solid #26382d",
        "border-radius:10px",
        "padding:16px",
        "min-width:0"
    ].join(";");

    const iconElement = document.createElement("div");
    iconElement.textContent = icon;
    iconElement.style.cssText = "font-size:20px;margin-bottom:8px";

    const heading = document.createElement("h3");
    heading.textContent = title;
    heading.style.cssText = "color:#39ff88;font-size:14px;margin:0 0 8px";

    const mainValue = document.createElement("strong");
    mainValue.textContent = value;
    mainValue.style.cssText = "display:block;color:#f1f5f2;font-size:20px;margin-bottom:6px;overflow-wrap:anywhere";

    const detail = document.createElement("p");
    detail.textContent = description;
    detail.style.cssText = "color:#a6b3aa;font-size:12px;line-height:1.5;margin:0";

    card.append(iconElement, heading, mainValue, detail);
    return card;
}


function getInsightNumericStats(preview, column) {
    const values = preview.rows
        .map(row => convertToNumber(row[column]))
        .filter(value => value !== null)
        .sort((a, b) => a - b);

    if (!values.length) return null;

    const sum = values.reduce((total, value) => total + value, 0);
    const mean = sum / values.length;
    const middle = Math.floor(values.length / 2);
    const median = values.length % 2 === 0
        ? (values[middle - 1] + values[middle]) / 2
        : values[middle];

    const q1 = values[Math.floor((values.length - 1) * 0.25)];
    const q3 = values[Math.floor((values.length - 1) * 0.75)];
    const iqr = q3 - q1;
    const lowerLimit = q1 - 1.5 * iqr;
    const upperLimit = q3 + 1.5 * iqr;
    const outliers = iqr === 0
        ? []
        : values.filter(value => value < lowerLimit || value > upperLimit);

    return {
        count: values.length,
        mean,
        median,
        min: values[0],
        max: values[values.length - 1],
        outliers
    };
}


function renderInsights(preview, analysis) {
    const chartsContainer = document.getElementById("chartsContainer");
    if (!chartsContainer) return;

    // Reutiliza a seção para não duplicá-la após operações de tratamento.
    let section = document.getElementById("insightsSection");

    if (!section) {
        section = document.createElement("section");
        section.id = "insightsSection";
        section.style.cssText = "margin-top:24px;padding:18px;background:#0c120e;border:1px solid #26382d;border-radius:12px";

        const heading = document.createElement("h2");
        heading.textContent = "Insights dos Dados";
        heading.style.cssText = "color:#39ff88;font-size:20px;margin:0 0 6px";

        const intro = document.createElement("p");
        intro.textContent = "Interpretações automáticas e indicadores encontrados na base.";
        intro.style.cssText = "color:#89958d;font-size:12px;margin:0 0 16px";

        const grid = document.createElement("div");
        grid.id = "insightsGrid";
        grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px";

        const note = document.createElement("p");
        note.id = "insightsNote";
        note.style.cssText = "color:#89958d;font-size:11px;margin:14px 0 0";

        section.append(heading, intro, grid, note);
        chartsContainer.insertAdjacentElement("afterend", section);
    }

    const grid = document.getElementById("insightsGrid");
    const note = document.getElementById("insightsNote");
    grid.replaceChildren();

    const cards = [];
    const totalRows = Number(analysis?.total_rows ?? preview.total ?? preview.rows.length);
    const missing = Number(analysis?.total_missing ?? 0);
    const duplicates = Number(analysis?.total_duplicates ?? 0);
    const completeness = totalRows > 0
        ? Math.max(0, (((totalRows * Math.max(1, Number(analysis?.total_columns || preview.columns.length))) - missing) / (totalRows * Math.max(1, Number(analysis?.total_columns || preview.columns.length)))) * 100)
        : 0;

    // Indicador de qualidade usa os totais calculados no backend.
    if (totalRows > 0) {
        const missingText = `${missing} ${missing === 1 ? "valor ausente" : "valores ausentes"}`;
        const duplicateText = `${duplicates} ${duplicates === 1 ? "linha duplicada" : "linhas duplicadas"}`;

        cards.push(createInsightCard(
            "Qualidade dos dados",
            `${completeness.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`,
            `${missingText} e ${duplicateText} identificados na base.`,
            "✦"
        ));
    }

    const numericColumns = getUsefulNumericColumns(preview);
    const numericStats = numericColumns
        .map(column => ({ column, stats: getInsightNumericStats(preview, column) }))
        .filter(item => item.stats)
        .sort((a, b) => b.stats.count - a.stats.count);

    // Resume a primeira coluna numérica útil, sem inventar significado para ela.
    if (numericStats.length > 0) {
        const { column, stats } = numericStats[0];

        cards.push(createInsightCard(
            `Resumo de ${column}`,
            `Média: ${formatNumber(stats.mean)}`,
            `Mediana: ${formatNumber(stats.median)} · Mínimo: ${formatNumber(stats.min)} · Máximo: ${formatNumber(stats.max)}.`,
            "∑"
        ));

        if (stats.outliers.length > 0) {
            cards.push(createInsightCard(
                `Possíveis extremos em ${column}`,
                `${stats.outliers.length} valor(es)`,
                `Foram encontrados valores fora do intervalo de 1,5 × IQR. Vale investigar antes de removê-los.`,
                "⚠"
            ));
        }
    }

    // Identifica a categoria mais frequente nas colunas categóricas elegíveis.
    const dateColumns = getDateColumns(preview);
    const categoryColumns = getCategoricalColumns(preview, dateColumns);

    const categoryHighlights = categoryColumns
        .map(column => {
            const counts = getCategoryCounts(preview, column);
            const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
            const total = entries.reduce((sum, item) => sum + item[1], 0);

            return {
                column,
                top: entries[0],
                total,
                share: total > 0 ? (entries[0][1] / total) * 100 : 0
            };
        })
        .filter(item => item.top && item.total >= 3)
        .sort((a, b) => b.share - a.share);

    if (categoryHighlights.length > 0) {
        const best = categoryHighlights[0];

        cards.push(createInsightCard(
            `Categoria predominante: ${best.column}`,
            best.top[0],
            `${best.top[1]} de ${best.total} registros válidos (${best.share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%) pertencem a essa categoria.`,
            "▥"
        ));
    }

    if (cards.length === 0) {
        cards.push(createInsightCard(
            "Dados insuficientes",
            "Sem insights disponíveis",
            "Envie uma base com mais registros e colunas numéricas ou categóricas para gerar interpretações.",
            "ⓘ"
        ));
    }

    cards.forEach(card => grid.appendChild(card));

    const showing = Number(preview.showing ?? preview.rows.length);
    const total = Number(preview.total ?? totalRows);

    note.textContent = showing < total
        ? `Atenção: os cálculos estatísticos e as categorias acima usam a prévia de ${showing} de ${total} registros. Os indicadores gerais de qualidade usam a base completa.`
        : `Análise baseada nos ${showing} registros disponíveis na prévia.`;
}



// =====================================================
// ANÁLISE INTERPRETATIVA AUTOMÁTICA
// =====================================================

function normalizeColumnName(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}


function findColumnByTerms(columns, terms) {
    return columns.find(column => {
        const normalized = normalizeColumnName(column);
        return terms.some(term =>
            normalized === term ||
            normalized.includes(term)
        );
    }) || null;
}


function formatInsightPercent(value) {
    return `${value.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    })}%`;
}


function createInterpretationItem(title, text, type = "info") {
    const item = document.createElement("article");
    item.className = "interpretation-item";

    const borderColor = type === "warning"
        ? "#b98b36"
        : type === "positive"
            ? "#238b5b"
            : "#26382d";

    item.style.cssText = [
        "background:#101512",
        `border:1px solid ${borderColor}`,
        "border-radius:9px",
        "padding:14px",
        "min-width:0"
    ].join(";");

    const heading = document.createElement("h3");
    heading.textContent = title;
    heading.style.cssText = "color:#39ff88;font-size:13px;margin:0 0 7px";

    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    paragraph.style.cssText = "color:#c3cec7;font-size:13px;line-height:1.6;margin:0";

    item.append(heading, paragraph);
    return item;
}


function renderInterpretation(preview, analysis) {
    const anchor = document.getElementById("insightsSection") ||
        document.getElementById("chartsContainer");

    if (!anchor) return;

    let section = document.getElementById("interpretationSection");

    if (!section) {
        section = document.createElement("section");
        section.id = "interpretationSection";
        section.style.cssText = "margin-top:18px;padding:18px;background:#0c120e;border:1px solid #26382d;border-radius:12px";

        const heading = document.createElement("h2");
        heading.textContent = "Análise Interpretativa";
        heading.style.cssText = "color:#39ff88;font-size:20px;margin:0 0 6px";

        const intro = document.createElement("p");
        intro.textContent = "Leitura automática dos principais padrões encontrados nos dados.";
        intro.style.cssText = "color:#89958d;font-size:12px;margin:0 0 16px";

        const list = document.createElement("div");
        list.id = "interpretationList";
        list.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px";

        const footer = document.createElement("p");
        footer.id = "interpretationFooter";
        footer.style.cssText = "color:#89958d;font-size:11px;line-height:1.5;margin:14px 0 0";

        section.append(heading, intro, list, footer);
        anchor.insertAdjacentElement("afterend", section);
    }

    const list = document.getElementById("interpretationList");
    const footer = document.getElementById("interpretationFooter");
    list.replaceChildren();

    const findings = [];
    const columns = preview.columns || [];
    const rows = preview.rows || [];

    const totalRows = Number(
        analysis?.total_rows ?? preview.total ?? rows.length
    );
    const missing = Number(analysis?.total_missing ?? 0);
    const duplicates = Number(analysis?.total_duplicates ?? 0);

    // 1. Qualidade geral: descreve o que foi efetivamente medido.
    if (missing > 0 || duplicates > 0) {
        const parts = [];

        if (missing > 0) {
            parts.push(`${missing} ${missing === 1 ? "valor está ausente" : "valores estão ausentes"}`);
        }

        if (duplicates > 0) {
            parts.push(`${duplicates} ${duplicates === 1 ? "linha duplicada foi identificada" : "linhas duplicadas foram identificadas"}`);
        }

        findings.push({
            title: "Atenção à qualidade da base",
            text: `${parts.join(" e ")}. Recomenda-se revisar esses registros antes de utilizar os resultados em relatórios ou decisões.`,
            type: "warning"
        });
    } else {
        findings.push({
            title: "Qualidade dos registros",
            text: "A análise geral não identificou valores ausentes nem linhas duplicadas. Isso não garante, por si só, que todos os dados estejam corretos.",
            type: "positive"
        });
    }

    // 2. Categoria mais frequente.
    const dateColumns = getDateColumns(preview);
    const categoryColumns = getCategoricalColumns(preview, dateColumns);

    const categoryResults = categoryColumns.map(column => {
        const counts = getCategoryCounts(preview, column);
        const entries = Object.entries(counts)
            .sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((sum, entry) => sum + entry[1], 0);

        return {
            column,
            top: entries[0],
            total,
            share: total > 0 ? entries[0][1] / total * 100 : 0
        };
    }).filter(result => result.top && result.total >= 3)
      .sort((a, b) => b.share - a.share);

    if (categoryResults.length > 0) {
        const result = categoryResults[0];

        findings.push({
            title: `Destaque em ${result.column}`,
            text: `"${result.top[0]}" é a categoria mais frequente, com ${result.top[1]} de ${result.total} registros válidos (${formatInsightPercent(result.share)}). Essa categoria tem a maior participação nessa coluna.`,
            type: "positive"
        });
    }

    // 3. Métricas numéricas com nomes semanticamente reconhecíveis.
    const quantityColumn = findColumnByTerms(columns, [
        "quantidade", "qtd", "volume", "unidades"
    ]);

    const revenueColumn = findColumnByTerms(columns, [
        "receita", "faturamento", "valor_total", "total_venda",
        "vendas_total", "valor_venda", "revenue"
    ]);

    const profitColumn = findColumnByTerms(columns, [
        "lucro", "margem", "profit"
    ]);

    const priceColumn = findColumnByTerms(columns, [
        "preco", "valor_unitario", "preco_unitario", "price"
    ]);

    const semanticColumns = [
        ["Quantidade", quantityColumn],
        ["Receita ou faturamento", revenueColumn],
        ["Lucro ou margem", profitColumn],
        ["Preço", priceColumn]
    ];

    semanticColumns.forEach(([label, column]) => {
        if (!column) return;

        const stats = getInsightNumericStats(preview, column);
        if (!stats) return;

        let text = `Foram analisados ${stats.count} valores válidos. A média é ${formatNumber(stats.mean)}, a mediana é ${formatNumber(stats.median)} e os valores variam de ${formatNumber(stats.min)} a ${formatNumber(stats.max)}.`;

        if (label === "Receita ou faturamento") {
            text += " A média representa o valor médio por registro disponível, não necessariamente a receita média por cliente ou produto.";
        }

        findings.push({
            title: `Análise de ${label.toLowerCase()}: ${column}`,
            text,
            type: "info"
        });
    });

    // 4. Relação entre quantidade e preço/receita, sem afirmar causalidade.
    if (quantityColumn && (priceColumn || revenueColumn)) {
        const otherColumn = revenueColumn || priceColumn;
        const validPairs = rows.map(row => ({
            quantity: convertToNumber(row[quantityColumn]),
            value: convertToNumber(row[otherColumn])
        })).filter(pair =>
            pair.quantity !== null && pair.value !== null
        );

        if (validPairs.length >= 3) {
            const quantityValues = validPairs.map(pair => pair.quantity);
            const valueValues = validPairs.map(pair => pair.value);
            const distinctQuantities = new Set(quantityValues).size;
            const distinctValues = new Set(valueValues).size;

            if (distinctQuantities >= 2 && distinctValues >= 2) {
                const valueLabel = revenueColumn ? "receita/faturamento" : "preço";

                findings.push({
                    title: "Variáveis numéricas para comparação",
                    text: `A base possui ${validPairs.length} registros com ${quantityColumn} e ${otherColumn} preenchidos. O gráfico de dispersão pode ajudar a investigar como essas variáveis se distribuem em conjunto; isso não demonstra, sozinho, uma relação de causa e efeito.`,
                    type: "info"
                });
            }
        }
    }

    // 5. Possíveis valores extremos em colunas numéricas.
    const numericColumns = getUsefulNumericColumns(preview);
    const outlierResults = numericColumns.map(column => ({
        column,
        stats: getInsightNumericStats(preview, column)
    })).filter(item => item.stats && item.stats.outliers.length > 0)
      .sort((a, b) => b.stats.outliers.length - a.stats.outliers.length);

    if (outlierResults.length > 0) {
        const result = outlierResults[0];

        findings.push({
            title: `Valores que merecem revisão: ${result.column}`,
            text: `${result.stats.outliers.length} possível(is) valor(es) extremo(s) foi/foram identificado(s) pelo critério de 1,5 × intervalo interquartil (IQR). Esses valores devem ser conferidos no contexto do negócio antes de qualquer alteração.`,
            type: "warning"
        });
    }

    // 6. Quando a prévia é limitada, deixa explícito o alcance da interpretação.
    if (findings.length === 0) {
        findings.push({
            title: "Dados insuficientes para interpretação",
            text: "Não foram encontrados padrões suficientes nas colunas disponíveis. Uma base com mais registros e campos numéricos ou categóricos pode permitir novas análises.",
            type: "info"
        });
    }

    findings.forEach(finding => {
        list.appendChild(
            createInterpretationItem(
                finding.title,
                finding.text,
                finding.type
            )
        );
    });

    const showing = Number(preview.showing ?? rows.length);
    const total = Number(preview.total ?? totalRows);

    footer.textContent = showing < total
        ? `Esta interpretação utiliza ${showing} de ${total} registros exibidos na prévia. Os totais gerais de valores ausentes e duplicados são fornecidos pela análise completa do arquivo.`
        : `Esta interpretação foi gerada a partir dos ${showing} registros disponíveis. As conclusões são descritivas e devem ser avaliadas considerando o contexto dos dados.`;
}


// =====================================================
// EXECUTA UMA OPERAÇÃO DE TRATAMENTO
// =====================================================

async function executeCleaning(action, extraData = {}) {
    const buttons = [
        removeDuplicatesButton,
        removeEmptyRowsButton,
        trimTextButton,
        fillMissingButton,
        resetDataButton
    ].filter(Boolean);

    buttons.forEach(button => {
        button.disabled = true;
    });

    showCleaningMessage("Aplicando tratamento...");

    try {
        await apiRequest("/api/clean", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                action,
                ...extraData
            })
        });

        // Busca os dados atualizados no servidor
        const updatedData = await apiRequest("/api/data");

        renderDashboard(updatedData);

        showCleaningMessage("Tratamento aplicado com sucesso!");

    } catch (error) {
        showCleaningMessage(error.message, true);

    } finally {
        buttons.forEach(button => {
            button.disabled = false;
        });
    }
}


// =====================================================
// REMOVER DUPLICADOS
// =====================================================

if (removeDuplicatesButton) {
    removeDuplicatesButton.addEventListener("click", () => {
        executeCleaning("remove_duplicates");
    });
}


// =====================================================
// REMOVER LINHAS COMPLETAMENTE VAZIAS
// =====================================================

if (removeEmptyRowsButton) {
    removeEmptyRowsButton.addEventListener("click", () => {
        executeCleaning("remove_empty_rows");
    });
}


// =====================================================
// LIMPAR ESPAÇOS DOS TEXTOS
// =====================================================

if (trimTextButton) {
    trimTextButton.addEventListener("click", () => {
        executeCleaning("trim_text");
    });
}


// =====================================================
// PREENCHER VALORES AUSENTES
// =====================================================

if (fillMissingButton) {
    fillMissingButton.addEventListener("click", () => {
        const column = cleanColumn?.value;
        const strategy = fillStrategy?.value || "auto";

        if (!column) {
            showCleaningMessage(
                "Selecione uma coluna para realizar o tratamento.",
                true
            );
            return;
        }

        executeCleaning("fill_missing", {
            column,
            strategy
        });
    });
}


// =====================================================
// RESTAURAR DADOS ORIGINAIS
// =====================================================

if (resetDataButton) {
    resetDataButton.addEventListener("click", async () => {
        resetDataButton.disabled = true;

        showCleaningMessage("Restaurando dados originais...");

        try {
            await apiRequest("/api/reset", {
                method: "POST"
            });

            const originalData = await apiRequest("/api/data");

            renderDashboard(originalData);

            showCleaningMessage(
                "Dados originais restaurados com sucesso!"
            );

        } catch (error) {
            showCleaningMessage(error.message, true);

        } finally {
            resetDataButton.disabled = false;
        }
    });
}


// =====================================================
// BAIXAR CSV TRATADO
// =====================================================

if (downloadDataButton) {
    downloadDataButton.addEventListener("click", () => {
        downloadDataButton.disabled = true;

        showCleaningMessage("Preparando arquivo para download...");

        // A rota Flask retorna o arquivo como anexo.
        window.location.href = "/api/download";

        setTimeout(() => {
            downloadDataButton.disabled = false;
            showCleaningMessage(
                "Solicitação de download enviada."
            );
        }, 1500);
    });
}
