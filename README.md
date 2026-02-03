# Postman Performance Report Comparison Tool

A web-based tool to compare multiple Postman performance test reports side-by-side. This tool allows you to upload multiple HTML performance reports and visualize the differences in performance metrics.

## Features

- **Multi-Report Upload**: Upload and compare 2 or more performance test reports
- **Visual Comparison**: Side-by-side metrics comparison with delta indicators
- **Interactive Charts**: Time-series charts showing response time and throughput trends
- **Detailed Metrics Table**: Per-request performance metrics comparison
- **Search & Filter**: Filter requests by name in the comparison table
- **Dark Theme**: Easy-on-the-eyes dark interface optimized for data analysis

## How to Use

### 1. Generate Performance Reports in Postman

In the Postman desktop app:
1. Run a performance test on your collection
2. After the test completes, export the report as HTML
3. Repeat for multiple test runs you want to compare

### 2. Open the Comparison Tool

Simply open `index.html` in your web browser. No server or installation required!

```bash
# From the ReportComparisonApp directory
open index.html
```

### 3. Upload Reports

1. Click the "Choose Files" button
2. Select multiple HTML performance report files
3. The tool will automatically load and parse all reports

### 4. Compare Reports

Once loaded, you can:
- Select which report to compare against using the dropdown
- View summary metrics at the top (total requests, throughput, response times, etc.)
- Analyze performance trends in the interactive chart
- Examine per-request metrics in the detailed table
- Search/filter specific requests using the search box

## Metrics Displayed

### Summary Metrics
- **Total Requests**: Total number of requests sent during the test
- **Throughput**: Requests per second
- **Average Response Time**: Mean response time across all requests
- **P90, P95, P99**: Response time percentiles (90th, 95th, 99th)
- **Error Rate**: Percentage of failed requests

### Per-Request Metrics
- Request method (GET, POST, PUT, DELETE)
- Request name and endpoint
- Total requests count
- Requests per second
- Response times (Min, Avg, P90, P95, P99, Max)
- Error percentage

### Time Series Charts
- Average response time over test duration
- Throughput (requests/second) over time
- Comparison between multiple test runs

## File Structure

```
ReportComparisonApp/
├── index.html          # Main HTML file
├── styles.css          # Dark theme styling
├── app.js              # Core JavaScript logic
├── README.md           # This file
└── *.html              # Your Postman performance reports
```

## Browser Compatibility

Works best on modern browsers:
- Chrome/Edge (recommended)
- Firefox
- Safari

## Tips

1. **Naming Convention**: Give your performance tests descriptive names in Postman so they're easy to identify in the comparison tool

2. **Consistent Test Conditions**: For meaningful comparisons, try to keep test conditions similar (same VU count, duration, etc.)

3. **Multiple Runs**: Compare multiple runs of the same collection to identify performance trends or regressions

4. **Delta Indicators**:
   - Green delta = improvement (lower response time, higher throughput)
   - Red delta = degradation (higher response time, lower throughput)

## Troubleshooting

**Reports not loading?**
- Ensure you're uploading HTML files exported from Postman performance tests
- Check browser console for error messages

**Charts not displaying?**
- Make sure you have an internet connection (Chart.js loads from CDN)
- Try refreshing the page

**Missing data in comparison?**
- Ensure both reports test the same collection/endpoints
- Reports may have different endpoints which will show as separate rows

## Technical Details

- **Framework**: Vanilla JavaScript (no dependencies except Chart.js)
- **Charts**: Chart.js v2.9.4
- **Data Format**: Parses embedded JSON from Postman HTML reports
- **Performance**: Client-side processing, no server required

## License

Free to use and modify for your testing needs.

## Support

Please leverage this project at your own risk. This is an open source community project with minimal support. All code has been generated from Claude code.

# Screenshots

<img width="895" height="825" alt="Screenshot 2026-02-03 at 5 19 13 pm" src="https://github.com/user-attachments/assets/a6376a4e-12ed-416c-8d3a-5fa4de9e4f75" />
<img width="901" height="587" alt="Screenshot 2026-02-03 at 5 19 16 pm" src="https://github.com/user-attachments/assets/f42b6b5b-1e9d-4817-96c0-e4b1d4a7bb83" />

