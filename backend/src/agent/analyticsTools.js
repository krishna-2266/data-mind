
export function runAnalyticsTool({ plan, rows, columns }) {
  const allowedOperations = [
    'department_average',
    'filter_below',
    'top_students',
    'average',
    'count',
    'clarify'
  ];

  if (!allowedOperations.includes(plan.operation)) {
    throw new Error('Unsupported analytics operation.');
  }

  if (plan.operation === 'clarify') {
    return {
      columns: [],
      rows: [],
      summary: plan.explanation ||
        'Please clarify which metric or student group you want to analyze.'
    };
  }

  const validColumn = (name) =>
    typeof name === 'string' && columns.includes(name);

  if (plan.operation === 'count') {
    return {
      columns: ['total_students'],
      rows: [{ total_students: rows.length }],
      summary: `The dataset contains ${rows.length} records.`
    };
  }

  if (plan.operation === 'department_average') {
    const departmentColumn = columns.find(c =>
      ['department', 'branch'].includes(c.toLowerCase())
    );

    const marksColumn = plan.column || columns.find(c =>
      ['marks', 'score', 'grade'].some(k => c.toLowerCase().includes(k))
    );

    if (!departmentColumn || !validColumn(marksColumn)) {
      throw new Error('Department or marks column was not found.');
    }

    const groups = {};

    for (const row of rows) {
      const department = row[departmentColumn];
      const marks = Number(row[marksColumn]);

      if (department && Number.isFinite(marks)) {
        groups[department] ??= [];
        groups[department].push(marks);
      }
    }

    const output = Object.entries(groups).map(([department, values]) => ({
      department,
      average_marks: Number(
        (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
      ),
      student_count: values.length
    })).sort((a, b) => b.average_marks - a.average_marks);

    return {
      columns: ['department', 'average_marks', 'student_count'],
      rows: output,
      summary: output.length
        ? `${output[0].department} has the highest average marks (${output[0].average_marks}).`
        : 'No valid department marks were found.'
    };
  }

  if (plan.operation === 'average') {
    const column = plan.column;

    if (!validColumn(column)) {
      throw new Error('The requested numeric column does not exist.');
    }

    const values = rows.map(r => Number(r[column])).filter(Number.isFinite);

    if (!values.length) throw new Error('No numeric values found.');

    const average = values.reduce((a, b) => a + b, 0) / values.length;

    return {
      columns: ['column', 'average', 'records'],
      rows: [{
        column,
        average: Number(average.toFixed(2)),
        records: values.length
      }],
      summary: `The average ${column} is ${average.toFixed(2)}.`
    };
  }

  if (plan.operation === 'filter_below') {
    if (!validColumn(plan.column) || !Number.isFinite(plan.threshold)) {
      throw new Error('Invalid column or threshold for filtering.');
    }

    const matchingRows = rows.filter(row => {
      const value = Number(row[plan.column]);
      return Number.isFinite(value) && value < plan.threshold;
    });

    return {
      summary: `${matchingRows.length} students have ${plan.column} below ${plan.threshold}.`,
      explanation: `DataMind checked the ${plan.column} column for all ${rows.length} records and selected records with values strictly below ${plan.threshold}.`,
      columns,
      rows: matchingRows
    };
  }

  if (plan.operation === 'top_students') {
    const column = plan.column;

    if (!validColumn(column)) {
      throw new Error('The requested ranking column does not exist.');
    }

    const limit = Math.min(Math.max(Number(plan.limit) || 5, 1), 20);

    const output = [...rows]
      .filter(r => Number.isFinite(Number(r[column])))
      .sort((a, b) => Number(b[column]) - Number(a[column]))
      .slice(0, limit);

    return {
      columns,
      rows: output,
      summary: `Showing the top ${output.length} records by ${column}.`
    };
  }
}
