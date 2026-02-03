// Global state
let reports = [];
let selectedReportIndex = 0;
let comparisonReportIndex = null;
let performanceChart = null;

// File input handler
document.getElementById('fileInput').addEventListener('change', handleFileSelect);

function handleFileSelect(event) {
    const files = event.target.files;
    if (files.length === 0) return;

    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '<h3>Loading reports...</h3>';

    // Read all files
    const filePromises = Array.from(files).map(file => readReportFile(file));

    Promise.all(filePromises)
        .then(loadedReports => {
            reports = loadedReports.filter(r => r !== null);

            if (reports.length === 0) {
                fileList.innerHTML = '<p style="color: #f44336;">No valid reports found. Please upload Postman performance HTML reports.</p>';
                return;
            }

            displayFileList();

            // Display all reports in comparison view
            document.getElementById('comparisonSection').style.display = 'block';
            document.getElementById('uploadSection').style.display = 'none';
            displayAllReports();
        })
        .catch(error => {
            console.error('Error loading reports:', error);
            fileList.innerHTML = '<p style="color: #f44336;">Error loading reports. Please try again.</p>';
        });
}

function readReportFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = function(e) {
            try {
                const htmlContent = e.target.result;
                const report = parseReport(htmlContent, file.name);
                resolve(report);
            } catch (error) {
                console.error(`Error parsing ${file.name}:`, error);
                resolve(null);
            }
        };

        reader.onerror = reject;
        reader.readAsText(file);
    });
}

function parseReport(htmlContent, fileName) {
    // Create a temporary DOM element to parse HTML
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, 'text/html');

    // Extract JSON data from script tag
    const dataScript = doc.getElementById('data');
    if (!dataScript) {
        console.error('No data script found in', fileName);
        return null;
    }

    const jsonData = JSON.parse(dataScript.textContent);

    // Parse CSV strings into arrays
    const parseCSV = (str) => str ? str.split(',').filter(v => v !== '') : [];
    const parseNumericCSV = (str) => parseCSV(str).map(v => parseFloat(v) || 0);

    // Extract summary metrics from HTML
    const summaryMetrics = extractSummaryMetrics(doc, jsonData);

    // Extract per-request data from HTML tables
    const requestData = extractRequestData(doc);

    return {
        fileName: fileName,
        metadata: {
            performanceRunId: jsonData.performanceRunId,
            performanceRunName: jsonData.performanceRunName || 'Unnamed Run',
            performanceRunNumber: jsonData.performanceRunNumber,
            collectionName: jsonData.collectionName,
            startTime: jsonData.startTime,
            endTime: jsonData.endTime
        },
        summary: summaryMetrics,
        timeSeries: {
            timestamps: parseCSV(jsonData.avgResponseTimeXValues),
            avgResponseTime: parseNumericCSV(jsonData.avgResponseTimeYValues),
            p90ResponseTime: parseNumericCSV(jsonData.p90ResponseTimeYValues),
            p95ResponseTime: parseNumericCSV(jsonData.p95ResponseTimeYValues),
            p99ResponseTime: parseNumericCSV(jsonData.p99ResponseTimeYValues),
            minResponseTime: parseNumericCSV(jsonData.minResponseTimeYValues),
            maxResponseTime: parseNumericCSV(jsonData.maxResponseTimeYValues),
            vus: parseNumericCSV(jsonData.vusYValues),
            throughput: parseNumericCSV(jsonData.requestThroughput),
            errorRate: parseNumericCSV(jsonData.errorRate)
        },
        requests: requestData
    };
}

function extractSummaryMetrics(doc, jsonData) {
    // Try to extract from HTML metric-detail divs
    const metricDetails = doc.querySelectorAll('.metric-detail');
    let totalRequests = 0;
    let throughput = 0;
    let avgResponseTime = 0;
    let errorRate = 0;

    metricDetails.forEach(detail => {
        const title = detail.querySelector('.title');
        const data = detail.querySelector('.metric-data');

        if (title && data) {
            const titleText = title.textContent.trim().toLowerCase();
            const dataText = data.textContent.trim();
            const numericValue = parseFloat(dataText.replace(/[^0-9.-]/g, ''));

            if (titleText.includes('total requests')) {
                totalRequests = numericValue;
            } else if (titleText.includes('throughput')) {
                throughput = numericValue;
            } else if (titleText.includes('average response')) {
                avgResponseTime = numericValue;
            } else if (titleText.includes('error rate')) {
                errorRate = numericValue;
            }
        }
    });

    // Calculate P90, P95, P99 from time series data if available
    const parseNumericCSV = (str) => str ? str.split(',').map(v => parseFloat(v) || 0).filter(v => v > 0) : [];

    const p90Values = parseNumericCSV(jsonData.p90ResponseTimeYValues);
    const p95Values = parseNumericCSV(jsonData.p95ResponseTimeYValues);
    const p99Values = parseNumericCSV(jsonData.p99ResponseTimeYValues);

    const calculateAverage = (arr) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

    return {
        totalRequests: totalRequests || 0,
        throughput: throughput || 0,
        avgResponseTime: avgResponseTime || 0,
        errorRate: errorRate || 0,
        p90: calculateAverage(p90Values) || 0,
        p95: calculateAverage(p95Values) || 0,
        p99: calculateAverage(p99Values) || 0
    };
}

function extractRequestData(doc) {
    const requests = [];

    // Find the table with request metrics (Section 2)
    // This is the table with "Total requests" column
    const tables = doc.querySelectorAll('table');
    let metricsTable = null;

    // Look for the table with "Total requests" and "Requests/s" headers
    tables.forEach(table => {
        const headers = Array.from(table.querySelectorAll('th')).map(th => th.textContent.trim());
        const headersText = headers.join(' ').toLowerCase();
        if (headersText.includes('total requests') && headersText.includes('requests/s')) {
            metricsTable = table;
        }
    });

    if (!metricsTable) {
        console.warn('Could not find metrics table');
        return requests;
    }

    const rows = metricsTable.querySelectorAll('tbody tr');
    rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length < 7) return;

        // Extract method from the first cell
        // The method is in a span with specific styling
        const firstCell = cells[0];
        let method = 'GET';
        let requestName = '';

        // Look for method in span with font-family IBM Plex Mono or color styling
        const methodSpan = firstCell.querySelector('span[style*="IBM Plex Mono"], span[style*="color"]');
        if (methodSpan) {
            const spanText = methodSpan.textContent.trim();
            if (/^(GET|POST|PUT|DELETE|PATCH)$/i.test(spanText)) {
                method = spanText.toUpperCase();
            }
        }

        // Extract request name (it's in a span with class 'styled-font' after the method)
        const nameSpan = firstCell.querySelector('.styled-font');
        if (nameSpan) {
            requestName = nameSpan.textContent.trim();
        } else {
            // Fallback: get all text and remove method
            requestName = firstCell.textContent.replace(method, '').trim().split('\n')[0].trim();
        }

        // Helper function to parse numeric values with commas
        const parseNumeric = (text) => {
            if (!text) return 0;
            return parseFloat(text.replace(/,/g, '')) || 0;
        };

        // Column order: Request, Total requests, Requests/s, Min, Avg, 90th, Max, Error %
        requests.push({
            method: method,
            name: requestName,
            url: '', // URL is in a separate div in the first cell, we can extract if needed
            totalRequests: parseNumeric(cells[1]?.textContent),
            requestsPerSecond: parseNumeric(cells[2]?.textContent),
            min: parseNumeric(cells[3]?.textContent),
            avg: parseNumeric(cells[4]?.textContent),
            p90: parseNumeric(cells[5]?.textContent),
            max: parseNumeric(cells[6]?.textContent),
            error: parseNumeric(cells[7]?.textContent)
        });
    });

    return requests;
}

function displayFileList() {
    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '<h3>Loaded Reports:</h3>';

    reports.forEach((report, index) => {
        const fileItem = document.createElement('div');
        fileItem.className = 'file-item';
        fileItem.innerHTML = `
            <span>${report.fileName} - ${report.metadata.collectionName}</span>
            <span class="status">✓ Loaded</span>
        `;
        fileList.appendChild(fileItem);
    });
}

function displayAllReports() {
    displaySummaryMetrics();
    displayChart();
    displayComparisonTable();
}

function displaySummaryMetrics() {
    const container = document.getElementById('summaryMetrics');
    container.innerHTML = '';

    const metrics = [
        { label: 'Total Requests', key: 'totalRequests', unit: '', higherIsBetter: true },
        { label: 'Throughput', key: 'throughput', unit: ' req/s', higherIsBetter: true },
        { label: 'Avg Response Time', key: 'avgResponseTime', unit: ' ms', higherIsBetter: false },
        { label: 'P90 Response Time', key: 'p90', unit: ' ms', higherIsBetter: false },
        { label: 'P95 Response Time', key: 'p95', unit: ' ms', higherIsBetter: false },
        { label: 'P99 Response Time', key: 'p99', unit: ' ms', higherIsBetter: false },
        { label: 'Error Rate', key: 'errorRate', unit: '%', higherIsBetter: false }
    ];

    const grid = document.createElement('div');
    grid.className = 'metrics-grid';

    metrics.forEach(metric => {
        const row = document.createElement('div');
        row.className = 'metric-row';

        // Label cell
        const labelCell = document.createElement('div');
        labelCell.className = 'metric-label-cell';
        labelCell.textContent = metric.label;
        row.appendChild(labelCell);

        // Get baseline value from first report
        const baselineValue = reports[0].summary[metric.key];

        // Value cells for each report
        reports.forEach((report, index) => {
            const valueCell = document.createElement('div');
            valueCell.className = 'metric-value-cell';

            const value = report.summary[metric.key];

            // For first report (baseline), just show the value
            if (index === 0) {
                valueCell.innerHTML = `
                    <div class="report-name">${report.fileName} <span style="color: #ff9800;">(Baseline)</span></div>
                    <div class="value">${formatNumber(value)}<span class="unit">${metric.unit}</span></div>
                `;
            } else {
                // For other reports, show value and delta comparison
                const delta = value - baselineValue;
                const percentChange = baselineValue !== 0 ? ((delta / baselineValue) * 100) : 0;
                const absPercentChange = Math.abs(percentChange).toFixed(1);

                // Determine if this is a positive or negative change based on the metric
                let isPositive;
                if (metric.higherIsBetter) {
                    isPositive = delta > 0;
                } else {
                    isPositive = delta < 0;
                }

                const deltaClass = isPositive ? 'positive' : 'negative';
                const deltaSign = delta > 0 ? '+' : '';
                const arrow = delta > 0 ? '↑' : (delta < 0 ? '↓' : '→');

                valueCell.innerHTML = `
                    <div class="report-name">${report.fileName}</div>
                    <div class="value">${formatNumber(value)}<span class="unit">${metric.unit}</span></div>
                    <div class="delta ${deltaClass}" style="margin-top: 8px; font-size: 0.85rem;">
                        ${arrow} ${deltaSign}${formatNumber(delta)}${metric.unit} (${deltaSign}${absPercentChange}%)
                    </div>
                `;
            }

            row.appendChild(valueCell);
        });

        grid.appendChild(row);
    });

    container.appendChild(grid);
}

function displayChart() {
    const ctx = document.getElementById('performanceChart').getContext('2d');

    // Destroy existing chart
    if (performanceChart) {
        performanceChart.destroy();
    }

    // Color palette for multiple reports
    const colors = [
        { border: '#ff9800', bg: 'rgba(255, 152, 0, 0.1)' },
        { border: '#42a5f5', bg: 'rgba(66, 165, 245, 0.1)' },
        { border: '#4caf50', bg: 'rgba(76, 175, 80, 0.1)' },
        { border: '#e91e63', bg: 'rgba(233, 30, 99, 0.1)' },
        { border: '#9c27b0', bg: 'rgba(156, 39, 176, 0.1)' },
        { border: '#00bcd4', bg: 'rgba(0, 188, 212, 0.1)' }
    ];

    // Prepare datasets for all reports
    const datasets = [];
    reports.forEach((report, index) => {
        const color = colors[index % colors.length];

        datasets.push({
            label: `${report.fileName} - Avg Response Time`,
            data: report.timeSeries.avgResponseTime,
            borderColor: color.border,
            backgroundColor: color.bg,
            yAxisID: 'y-axis-1',
            fill: false,
            tension: 0.1,
            borderDash: index > 0 ? [5, 5] : []
        });
    });

    // Use first report's timestamps for labels
    const labels = reports[0].timeSeries.timestamps.map((ts, i) => {
        const minutes = Math.floor(i * 0.5);
        const seconds = (i * 30) % 60;
        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    });

    performanceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: {
                display: true,
                position: 'bottom',
                labels: {
                    fontColor: '#e0e0e0',
                    usePointStyle: true
                }
            },
            scales: {
                xAxes: [{
                    gridLines: {
                        color: '#333',
                        zeroLineColor: '#444'
                    },
                    ticks: {
                        fontColor: '#999',
                        maxTicksLimit: 10
                    }
                }],
                yAxes: [{
                    id: 'y-axis-1',
                    position: 'left',
                    gridLines: {
                        color: '#333',
                        zeroLineColor: '#444'
                    },
                    ticks: {
                        fontColor: '#ff9800',
                        callback: function(value) {
                            return value + ' ms';
                        }
                    },
                    scaleLabel: {
                        display: true,
                        labelString: 'Response Time (ms)',
                        fontColor: '#ff9800'
                    }
                }]
            },
            tooltips: {
                mode: 'index',
                intersect: false,
                backgroundColor: 'rgba(0, 0, 0, 0.8)',
                titleFontColor: '#fff',
                bodyFontColor: '#fff',
                borderColor: '#444',
                borderWidth: 1
            }
        }
    });
}

function displayComparisonTable() {
    const container = document.getElementById('comparisonTable');
    container.innerHTML = '';

    // Collect all unique request names across all reports
    const allRequestNames = new Set();
    reports.forEach(report => {
        report.requests.forEach(req => {
            allRequestNames.add(req.name);
        });
    });

    // Create table
    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';

    // Create header
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');

    // Metrics to display
    const metrics = [
        { label: 'Request', field: 'name' },
        { label: 'Total Requests', field: 'totalRequests' },
        { label: 'Req/s', field: 'requestsPerSecond' },
        { label: 'Avg (ms)', field: 'avg' },
        { label: 'Min (ms)', field: 'min' },
        { label: 'P90 (ms)', field: 'p90' },
        { label: 'Max (ms)', field: 'max' },
        { label: 'Error %', field: 'error' }
    ];

    // Create header with metric labels and report columns
    metrics.forEach(metric => {
        const th = document.createElement('th');
        th.textContent = metric.label;
        th.style.position = 'sticky';
        th.style.top = '0';
        th.style.background = '#333';
        th.style.zIndex = '100';

        if (metric.field === 'name') {
            th.colSpan = 1;
            th.style.minWidth = '200px';
        } else {
            th.colSpan = reports.length;
            th.style.textAlign = 'center';
            th.style.borderLeft = '2px solid #444';
        }

        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    // Create sub-header row with report names
    const subHeaderRow = document.createElement('tr');
    const requestHeader = document.createElement('th');
    requestHeader.textContent = '';
    requestHeader.style.background = '#2a2a2a';
    subHeaderRow.appendChild(requestHeader);

    metrics.forEach((metric, idx) => {
        if (idx === 0) return; // Skip request column

        reports.forEach(report => {
            const th = document.createElement('th');
            th.textContent = report.fileName;
            th.style.fontSize = '0.75rem';
            th.style.fontWeight = 'normal';
            th.style.color = '#999';
            th.style.background = '#2a2a2a';
            th.style.padding = '8px';
            th.style.minWidth = '100px';
            subHeaderRow.appendChild(th);
        });
    });
    thead.appendChild(subHeaderRow);
    table.appendChild(thead);

    // Create body
    const tbody = document.createElement('tbody');

    allRequestNames.forEach(requestName => {
        const row = document.createElement('tr');

        // Find request data in each report
        const requestsData = reports.map(report =>
            report.requests.find(req => req.name === requestName)
        );

        // Get method and name from first available request
        const firstRequest = requestsData.find(r => r !== undefined);
        if (!firstRequest) return;

        // Request name cell
        const nameCell = document.createElement('td');
        nameCell.innerHTML = `
            <div class="request-cell">
                <span class="request-method ${firstRequest.method.toLowerCase()}">${firstRequest.method}</span>
                <span class="request-name">${firstRequest.name}</span>
            </div>
        `;
        row.appendChild(nameCell);

        // Metric cells for each report
        metrics.slice(1).forEach(metric => {
            requestsData.forEach(reqData => {
                const cell = document.createElement('td');
                cell.style.textAlign = 'center';

                if (reqData) {
                    const value = reqData[metric.field];
                    cell.textContent = value !== undefined ? formatNumber(value) : '-';
                } else {
                    cell.textContent = '-';
                    cell.style.color = '#666';
                }

                row.appendChild(cell);
            });
        });

        tbody.appendChild(row);
    });

    table.appendChild(tbody);
    container.appendChild(table);
}

function formatNumber(num) {
    if (num === undefined || num === null) return '0';
    if (typeof num === 'number') {
        return num % 1 === 0 ? num.toString() : num.toFixed(2);
    }
    return num.toString();
}

function filterTable() {
    const input = document.getElementById('searchInput');
    const filter = input.value.toUpperCase();
    const table = document.getElementById('comparisonTable');
    const rows = table.getElementsByTagName('tr');

    for (let i = 1; i < rows.length; i++) {
        const requestCell = rows[i].getElementsByTagName('td')[0];
        if (requestCell) {
            const textValue = requestCell.textContent || requestCell.innerText;
            rows[i].style.display = textValue.toUpperCase().indexOf(filter) > -1 ? '' : 'none';
        }
    }
}
