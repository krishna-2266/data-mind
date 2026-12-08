
import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { z } from 'zod';
import { generateAnalysisPlan } from '../lib/gemini.js';
import { runAnalyticsTool } from './analyticsTools.js';

const PlanSchema = z.object({
  operation: z.enum([
    'department_average',
    'filter_below',
    'top_students',
    'average',
    'count',
    'clarify'
  ]),
  column: z.string().nullable(),
  threshold: z.number().nullable(),
  limit: z.number().nullable(),
  explanation: z.string()
});

const AgentState = Annotation.Root({
  question: Annotation(),
  rows: Annotation(),
  columns: Annotation(),
  plan: Annotation(),
  result: Annotation(),
  trace: Annotation({
    reducer: (current, update) => [...current, ...update],
    default: () => []
  }),
  error: Annotation()
});

async function understandNode(state) {
  return {
    trace: [{
      step: 'Understand question',
      status: 'running',
      detail: 'Sending the question and available columns to Gemini.'
    }]
  };
}

async function planNode(state) {
  const rawPlan = await generateAnalysisPlan(
    state.question,
    state.columns
  );

  let plan = PlanSchema.parse(rawPlan);

  if (plan.operation === 'filter_below' &&
      (plan.threshold === null || !Number.isFinite(plan.threshold))) {
    plan = {
      ...plan,
      operation: 'clarify',
      explanation: `What numeric threshold should I use${plan.column ? ` for ${plan.column}` : ''}?`
    };
  }

  return {
    plan,
    trace: [{
      step: 'Create analysis plan',
      status: 'completed',
      detail: plan.explanation,
      operation: plan.operation
    }]
  };
}

async function validateNode(state) {
  const { plan, columns } = state;

  if (plan.column && !columns.includes(plan.column)) {
    throw new Error('Gemini selected a column that does not exist.');
  }

  if (plan.operation === 'filter_below' &&
      (plan.threshold === null || !Number.isFinite(plan.threshold))) {
    throw new Error('A valid numeric threshold is required.');
  }

  return {
    trace: [{
      step: 'Validate plan',
      status: 'completed',
      detail: 'The requested operation and columns passed validation.'
    }]
  };
}

async function executeNode(state) {
  const result = runAnalyticsTool({
    plan: state.plan,
    rows: state.rows,
    columns: state.columns
  });

  return {
    result,
    trace: [{
      step: 'Execute analytics tool',
      status: 'completed',
      detail: `Executed ${state.plan.operation} using read-only calculations.`
    }]
  };
}

const workflow = new StateGraph(AgentState)
  .addNode('understand', understandNode)
  .addNode('createPlan', planNode)
  .addNode('validate', validateNode)
  .addNode('execute', executeNode)
  .addEdge(START, 'understand')
  .addEdge('understand', 'createPlan')
  .addEdge('createPlan', 'validate')
  .addEdge('validate', 'execute')
  .addEdge('execute', END);

const analyticsGraph = workflow.compile();

export async function runAnalyticsAgent(input) {
  const output = await analyticsGraph.invoke({
    question: input.question,
    rows: input.rows,
    columns: input.columns,
    plan: null,
    result: null,
    trace: [],
    error: null
  });

  return {
    success: true,
    question: output.question,
    plan: output.plan,
    result: output.result,
    trace: output.trace
  };
}
