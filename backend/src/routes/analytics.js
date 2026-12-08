
import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { runAnalyticsAgent } from '../agent/analyticsGraph.js';
import { generateEducationInsights } from '../lib/gemini.js';

const router = express.Router();

function calculateEducationStatistics(rows, columns) {
  const numericColumns = columns.filter((column) => {
    const values = rows
      .map((row) => row[column])
      .filter((value) => value !== null && value !== undefined && value !== '');

    return (
      values.length > 0 &&
      values.every((value) => {
        if (typeof value === 'number') return Number.isFinite(value);
        return typeof value === 'string' && value.trim() !== '' &&
          Number.isFinite(Number(value));
      })
    );
  });

  const numericStatistics = numericColumns.map((column) => {
    const values = rows
      .map((row) => Number(row[column]))
      .filter(Number.isFinite);

    const total = values.reduce((sum, value) => sum + value, 0);

    return {
      column,
      count: values.length,
      missing: rows.length - values.length,
      average: Number((total / values.length).toFixed(2)),
      minimum: Math.min(...values),
      maximum: Math.max(...values)
    };
  });

  const categoricalColumns = columns.filter(
    (column) => !numericColumns.includes(column)
  );
  const groupStatistics = [];

  for (const categoryColumn of categoricalColumns.slice(0, 5)) {
    for (const numericColumn of numericColumns.slice(0, 5)) {
      const groups = new Map();

      for (const row of rows) {
        const category = row[categoryColumn];
        const value = Number(row[numericColumn]);

        if (
          category === null ||
          category === undefined ||
          category === '' ||
          !Number.isFinite(value)
        ) {
          continue;
        }

        const key = String(category);

        if (!groups.has(key)) {
          groups.set(key, { total: 0, count: 0 });
        }

        const group = groups.get(key);
        group.total += value;
        group.count += 1;
      }

      const results = Array.from(groups.entries())
        .map(([category, group]) => ({
          category,
          count: group.count,
          average: Number((group.total / group.count).toFixed(2))
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      if (results.length > 0) {
        groupStatistics.push({
          categoryColumn,
          numericColumn,
          groups: results
        });
      }
    }
  }

  const missingValues = columns.map((column) => ({
    column,
    missing: rows.filter(
      (row) =>
        row[column] === null ||
        row[column] === undefined ||
        row[column] === ''
    ).length
  }));

  return {
    totalRecords: rows.length,
    totalColumns: columns.length,
    numericStatistics,
    groupStatistics,
    missingValues
  };
}

const RequestSchema = z.object({
  question: z.string().trim().min(3).max(1000),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(10000),
  columns: z.array(z.string()).min(1).max(100),
  datasetId: z.string().uuid().optional()
});

router.post('/insights', requireAuth, async (req, res) => {
  try {
    const input = z.object({
      rows: z.array(z.record(z.string(), z.unknown()))
        .min(1)
        .max(10000),
      columns: z.array(z.string())
        .min(1)
        .max(100)
    }).parse(req.body);

    const safeRows = input.rows.map((row) => {
      const clean = {};

      for (const column of input.columns) {
        const value = row[column];

        if (
          value === null ||
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          clean[column] = value;
        }
      }

      return clean;
    });

    const statistics = calculateEducationStatistics(
      safeRows,
      input.columns
    );
    const insights = await generateEducationInsights(statistics);

    return res.json({
      success: true,
      insights,
      statistics
    });
  } catch (error) {
    console.error('Education insights error:', error);

    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: 'Invalid dataset format.',
        details: error.issues
      });
    }

    return res.status(500).json({
      success: false,
      error: error.message || 'Unable to generate education insights.'
    });
  }
});

router.post('/query', requireAuth, async (req, res) => {
  try {
    const input = RequestSchema.parse(req.body);

    // Ensure submitted records use only declared columns
    const safeRows = input.rows.map(row => {
      const clean = {};

      for (const column of input.columns) {
        const value = row[column];

        if (
          value === null ||
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          clean[column] = value;
        }
      }

      return clean;
    });

    const output = await runAnalyticsAgent({
      question: input.question,
      rows: safeRows,
      columns: input.columns
    });

    // Persist the analysis under the authenticated user
    const { data: savedHistory, error: saveError } = await supabaseAdmin
      .from('analysis_history')
      .insert({
        user_id: req.user.id,
        question: input.question,
        result: {
          plan: output.plan,
          result: output.result,
          trace: output.trace
        }
      })
      .select()
      .single();

    if (saveError) {
      console.error('========== SUPABASE INSERT DEBUG ==========');
      console.error('Message:', saveError.message);
      console.error('Code:', saveError.code);
      console.error('Details:', saveError.details);
      console.error('Hint:', saveError.hint);
      console.error('Full error:', JSON.stringify(saveError, null, 2));
      console.error('===========================================');

      return res.status(500).json({
        success: false,
        error: 'Analysis completed, but saving history failed.'
      });
    }

    console.log('Analysis history saved:', savedHistory.id);

    return res.json({
      ...output,
      historyId: savedHistory.id,
      createdAt: savedHistory.created_at
    });

  } catch (error) {
    console.error('Agent analytics error:', error);

    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request.',
        details: error.issues
      });
    }

    return res.status(500).json({
      success: false,
      error: error.message || 'Agent analysis failed.'
    });
  }
});

router.get('/history', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('analysis_history')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('HISTORY FETCH ERROR:', error);

      return res.status(500).json({
        success: false,
        error: 'Unable to load analysis history.'
      });
    }

    return res.json({
      success: true,
      history: data
    });
  } catch (error) {
    console.error('HISTORY ROUTE ERROR:', error);

    return res.status(500).json({
      success: false,
      error: 'Unexpected error loading history.'
    });
  }
});

export default router;
