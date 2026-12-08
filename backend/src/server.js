import analyticsRouter from './routes/analytics.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173'
}));
app.use(express.json({ limit: '5mb' }));
app.use('/api/analytics', analyticsRouter);

app.use(rateLimit({ windowMs: 60000, limit: 60 }));

app.get('/', (req, res) => {
  res.json({ name: 'DataMind AI API', status: 'running' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'DataMind AI' });
});

// Main read-only analytics endpoint
app.post('/api/analytics/query', (req, res) => {
  try {
    const { question, rows, columns } = req.body;

    if (!question || typeof question !== 'string') {
      return res.status(400).json({ error: 'Enter an analytics question.' });
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Upload a dataset first.' });
    }

    if (rows.length > 10000) {
      return res.status(413).json({ error: 'Maximum 10,000 rows allowed.' });
    }

    if (!Array.isArray(columns) || columns.length === 0) {
      return res.status(400).json({ error: 'Dataset columns are missing.' });
    }

    const q = question.toLowerCase();

    const findColumn = (names) =>
      columns.find(col =>
        names.some(name => col.toLowerCase().includes(name))
      );

    const marksCol = findColumn(['marks', 'score', 'grade']);
    const attendanceCol = findColumn(['attendance']);
    const departmentCol = findColumn(['department', 'branch']);
    const nameCol = findColumn(['student_name', 'name']);
    const idCol = findColumn(['student_id', 'roll_no']);

    let result;
    let action;

    // 1. Department comparison
    if (
      (q.includes('department') || q.includes('branch')) &&
      (q.includes('average') || q.includes('lowest') ||
       q.includes('highest') || q.includes('compare'))
    ) {
      if (!departmentCol || !marksCol) {
        return res.status(400).json({
          error: 'Department comparison requires department and marks columns.'
        });
      }

      const groups = {};

      rows.forEach(row => {
        const department = String(row[departmentCol] ?? 'Unknown');
        const mark = Number(row[marksCol]);

        if (!Number.isFinite(mark)) return;

        if (!groups[department]) groups[department] = [];
        groups[department].push(mark);
      });

      const data = Object.entries(groups).map(([department, values]) => ({
        department,
        average_marks: Number(
          (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
        ),
        student_count: values.length
      }));

      data.sort((a, b) => a.average_marks - b.average_marks);

      const selected = q.includes('highest') ? [...data].reverse() : data;

      result = {
        columns: ['department', 'average_marks', 'student_count'],
        rows: selected,
        summary: selected.length
          ? `${selected[0].department} has the ${
              q.includes('highest') ? 'highest' : 'lowest'
            } average marks: ${selected[0].average_marks}.`
          : 'No department data found.'
      };

      action = 'Compare average marks by department';
    }

    // 2. Top-performing students
    else if (
      q.includes('top') || q.includes('highest') ||
      q.includes('best performing')
    ) {
      if (!marksCol) {
        return res.status(400).json({
          error: 'A marks or score column is required.'
        });
      }

      const match = q.match(/top\s+(\d+)/);
      const limit = Math.min(Number(match?.[1] || 5), 20);

      const data = rows
        .filter(row => Number.isFinite(Number(row[marksCol])))
        .sort((a, b) => Number(b[marksCol]) - Number(a[marksCol]))
        .slice(0, limit)
        .map((row, index) => ({
          rank: index + 1,
          ...(nameCol ? { student_name: row[nameCol] } : {}),
          ...(idCol ? { student_id: row[idCol] } : {}),
          marks: Number(row[marksCol])
        }));

      result = {
        columns: Object.keys(data[0] || { rank: 0, marks: 0 }),
        rows: data,
        summary: `Found ${data.length} top-performing records.`
      };

      action = `Find the top ${limit} students`;
    }

    // 3. Attendance analysis
    else if (q.includes('attendance')) {
      if (!attendanceCol) {
        return res.status(400).json({
          error: 'An attendance column is required.'
        });
      }

      const threshold = q.includes('below 70') ? 70 : 75;

      const data = rows
        .filter(row =>
          Number.isFinite(Number(row[attendanceCol])) &&
          Number(row[attendanceCol]) < threshold
        )
        .slice(0, 100)
        .map(row => ({
          ...(nameCol ? { student_name: row[nameCol] } : {}),
          ...(idCol ? { student_id: row[idCol] } : {}),
          attendance: Number(row[attendanceCol])
        }));

      result = {
        columns: Object.keys(data[0] || { attendance: 0 }),
        rows: data,
        summary: `${data.length} records have attendance below ${threshold}%.`
      };

      action = `Find students with attendance below ${threshold}%`;
    }

    // 4. At-risk students
    else if (
      q.includes('risk') || q.includes('failing') ||
      q.includes('fail')
    ) {
      if (!marksCol) {
        return res.status(400).json({
          error: 'A marks column is required for risk analysis.'
        });
      }

      const data = rows
        .filter(row =>
          Number.isFinite(Number(row[marksCol])) &&
          Number(row[marksCol]) < 40
        )
        .map(row => ({
          ...(nameCol ? { student_name: row[nameCol] } : {}),
          ...(idCol ? { student_id: row[idCol] } : {}),
          marks: Number(row[marksCol])
        }));

      result = {
        columns: Object.keys(data[0] || { marks: 0 }),
        rows: data,
        summary: `${data.length} students have marks below 40 and may need academic support.`
      };

      action = 'Identify students scoring below 40';
    }

    // 5. Average marks
    else if (q.includes('average') || q.includes('mean')) {
      if (!marksCol) {
        return res.status(400).json({
          error: 'A marks or score column is required.'
        });
      }

      const values = rows
        .map(row => Number(row[marksCol]))
        .filter(Number.isFinite);

      const average = Number(
        (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
      );

      result = {
        columns: ['metric', 'value'],
        rows: [{ metric: 'Average marks', value: average }],
        summary: `The average marks are ${average}.`
      };

      action = 'Calculate average marks';
    }

    // 6. Record count
    else if (q.includes('count') || q.includes('how many')) {
      result = {
        columns: ['metric', 'value'],
        rows: [{ metric: 'Total records', value: rows.length }],
        summary: `The dataset contains ${rows.length} records.`
      };

      action = 'Count dataset records';
    }

    else {
      return res.status(400).json({
        error: 'I could not identify the requested analysis. Try asking about average marks, top students, attendance, at-risk students, or department comparisons.'
      });
    }

    res.json({
      success: true,
      question,
      plan: [
        { step: 1, action: 'Inspect uploaded dataset', status: 'completed' },
        { step: 2, action, status: 'completed' },
        { step: 3, action: 'Execute read-only analysis', status: 'completed' }
      ],
      toolCalls: [
        {
          tool: 'Dataset Inspector',
          observation: `${rows.length} records and ${columns.length} columns received.`
        },
        {
          tool: 'Analytics Engine',
          observation: result.summary
        }
      ],
      result
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Analytics processing failed.' });
  }
});


app.post('/api/analytics/query', (req, res) => {
  try {
    const { question, rows, columns } = req.body;

    if (!question || !Array.isArray(rows) || !Array.isArray(columns)) {
      return res.status(400).json({
        success: false,
        error: 'Question, rows and columns are required.'
      });
    }

    if (rows.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Your dataset is empty.'
      });
    }

    const q = question.toLowerCase();

    const findColumn = (terms) =>
      columns.find(col =>
        terms.some(term => col.toLowerCase().includes(term))
      );

    const marksKey = findColumn(['marks', 'score', 'grade']);
    const attendanceKey = findColumn(['attendance']);
    const departmentKey = findColumn(['department', 'branch']);
    const nameKey = findColumn(['student_name', 'name', 'student']);

    let resultRows = [];
    let resultColumns = [];
    let summary = '';

    const plan = [
      'Inspect the uploaded dataset and identify relevant columns.',
      'Select a suitable read-only analysis operation.',
      'Calculate the result and prepare the response.'
    ];

    const toolCalls = [
      {
        tool: 'Dataset Inspector',
        observation: `${rows.length} records and ${columns.length} columns inspected.`
      }
    ];

    // Department-wise average marks
    if (
      departmentKey &&
      marksKey &&
      (q.includes('department') || q.includes('branch')) &&
      (q.includes('average') || q.includes('highest') ||
       q.includes('lowest') || q.includes('compare'))
    ) {
      const groups = {};

      rows.forEach(row => {
        const department = row[departmentKey];
        const marks = Number(row[marksKey]);

        if (department && Number.isFinite(marks)) {
          if (!groups[department]) groups[department] = [];
          groups[department].push(marks);
        }
      });

      resultRows = Object.entries(groups).map(([department, values]) => ({
        department,
        average_marks: Number(
          (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
        ),
        student_count: values.length
      }));

      resultRows.sort((a, b) => b.average_marks - a.average_marks);

      resultColumns = ['department', 'average_marks', 'student_count'];

      summary = `${resultRows[0]?.department || 'No department'} has the highest average marks (${resultRows[0]?.average_marks ?? 'N/A'}).`;
    }

    // Attendance below a threshold
    else if (q.includes('attendance') && attendanceKey) {
      const match = q.match(/below\s+(\d+(?:\.\d+)?)/);
      const threshold = match ? Number(match[1]) : 75;

      resultRows = rows.filter(row =>
        Number(row[attendanceKey]) < threshold
      );

      resultColumns = columns;
      summary = `${resultRows.length} students have attendance below ${threshold}%.`;
    }

    // Students scoring below a threshold
    else if (
      marksKey &&
      (q.includes('below') || q.includes('fail') || q.includes('risk'))
    ) {
      const match = q.match(/below\s+(\d+(?:\.\d+)?)/);
      const threshold = match ? Number(match[1]) : 40;

      resultRows = rows.filter(row =>
        Number(row[marksKey]) < threshold
      );

      resultColumns = columns;
      summary = `${resultRows.length} students scored below ${threshold} marks.`;
    }

    // Top-performing students
    else if (
      marksKey &&
      (q.includes('top') || q.includes('highest') || q.includes('best'))
    ) {
      const match = q.match(/top\s+(\d+)/);
      const limit = match ? Math.min(Number(match[1]), 20) : 5;

      resultRows = [...rows]
        .sort((a, b) => Number(b[marksKey]) - Number(a[marksKey]))
        .slice(0, limit);

      resultColumns = columns;
      summary = `Showing the top ${resultRows.length} students by marks.`;
    }

    // Average marks
    else if (marksKey && (q.includes('average') || q.includes('mean'))) {
      const values = rows
        .map(row => Number(row[marksKey]))
        .filter(Number.isFinite);

      const average = values.reduce((a, b) => a + b, 0) / values.length;

      resultRows = [{ average_marks: Number(average.toFixed(2)) }];
      resultColumns = ['average_marks'];
      summary = `The average marks are ${average.toFixed(2)}.`;
    }

    // Total student count
    else if (q.includes('count') || q.includes('how many') || q.includes('number of')) {
      resultRows = [{ total_students: rows.length }];
      resultColumns = ['total_students'];
      summary = `Your dataset contains ${rows.length} students.`;
    }

    else {
      return res.status(400).json({
        success: false,
        error: 'I could not identify the requested analysis. Try asking about average marks, attendance, departments or top students.'
      });
    }

    toolCalls.push({
      tool: 'Analytics Engine',
      observation: summary
    });

    res.json({
      success: true,
      question,
      plan,
      toolCalls,
      result: {
        columns: resultColumns,
        rows: resultRows,
        summary
      }
    });

  } catch (error) {
    console.error('Analytics error:', error);

    res.status(500).json({
      success: false,
      error: 'An error occurred while analyzing the dataset.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`DataMind AI backend running at http://localhost:${PORT}`);
});
