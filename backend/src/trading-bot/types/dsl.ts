/**
 * DSL (Domain Specific Language) Types for Strategy Conditions
 */

export type ASTNodeType = 
  | 'comparison' 
  | 'logical' 
  | 'function' 
  | 'variable' 
  | 'literal';

export type ComparisonOperator = '>' | '>=' | '<' | '<=' | '==' | '!=';

export type LogicalOperator = 'AND' | 'OR' | 'NOT';

export type DSLFunction = 'cross_up' | 'cross_down' | 'highest' | 'lowest' | 'pct_change';

export interface ASTNode {
  type: ASTNodeType;
  operator?: ComparisonOperator | LogicalOperator;
  left?: ASTNode;
  right?: ASTNode;
  name?: string; // for variables and functions
  args?: ASTNode[]; // for function calls
  value?: number | string | boolean; // for literals
}

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

export type TokenType = 
  | 'NUMBER'
  | 'STRING'
  | 'IDENTIFIER'
  | 'OPERATOR'
  | 'COMPARISON'
  | 'LOGICAL'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'EOF';

export interface EvalContext {
  indicators: Record<string, number | null>;
  previousIndicators?: Record<string, number | null>;
  price: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  };
  previousPrice?: {
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  };
  // Historical data for highest/lowest functions
  history?: {
    high: number[];
    low: number[];
    close: number[];
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  message: string;
  position?: number;
  suggestion?: string;
}

export interface ValidationWarning {
  message: string;
  position?: number;
}

// Built-in variables available in DSL
export const BUILTIN_VARIABLES = [
  'open',
  'high',
  'low',
  'close',
  'volume',
] as const;

export type BuiltinVariable = typeof BUILTIN_VARIABLES[number];

// Built-in functions available in DSL
export const BUILTIN_FUNCTIONS: Record<DSLFunction, { args: number; description: string }> = {
  cross_up: { args: 2, description: 'Returns true when first argument crosses above second' },
  cross_down: { args: 2, description: 'Returns true when first argument crosses below second' },
  highest: { args: 1, description: 'Returns the highest value over N periods' },
  lowest: { args: 1, description: 'Returns the lowest value over N periods' },
  pct_change: { args: 2, description: 'Returns percentage change of value over N periods' },
};
