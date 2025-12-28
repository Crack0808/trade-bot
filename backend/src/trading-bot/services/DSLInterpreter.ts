/**
 * DSL Interpreter - Parses and evaluates strategy condition expressions
 * 
 * Supports:
 * - Comparison operators: >, >=, <, <=, ==, !=
 * - Logical operators: AND, OR, NOT
 * - Functions: cross_up, cross_down, highest, lowest
 * - Variables: close, open, high, low, volume, indicator names
 * 
 * Property 6: DSL Expression Evaluation Correctness
 */

import type {
  ASTNode,
  Token,
  TokenType,
  EvalContext,
  ValidationResult,
  ValidationError,
  DSLFunction,
} from '../types/index.js';

// Token patterns
const TOKEN_PATTERNS: Array<{ type: TokenType; pattern: RegExp }> = [
  { type: 'NUMBER', pattern: /^\d+(\.\d+)?/ },
  { type: 'COMPARISON', pattern: /^(>=|<=|==|!=|>|<)/ },
  { type: 'LOGICAL', pattern: /^(AND|OR|NOT)\b/i },
  { type: 'LPAREN', pattern: /^\(/ },
  { type: 'RPAREN', pattern: /^\)/ },
  { type: 'COMMA', pattern: /^,/ },
  { type: 'IDENTIFIER', pattern: /^[a-zA-Z_][a-zA-Z0-9_]*/ },
];

const BUILTIN_VARS = ['close', 'open', 'high', 'low', 'volume'];
const BUILTIN_FUNCS: DSLFunction[] = ['cross_up', 'cross_down', 'highest', 'lowest', 'pct_change'];

/**
 * Tokenizer - converts expression string to tokens
 */
export function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  const input = expression.trim();

  while (pos < input.length) {
    // Skip whitespace
    const whitespace = input.slice(pos).match(/^\s+/);
    if (whitespace) {
      pos += whitespace[0].length;
      continue;
    }

    let matched = false;

    for (const { type, pattern } of TOKEN_PATTERNS) {
      const match = input.slice(pos).match(pattern);
      if (match) {
        tokens.push({
          type,
          value: match[0],
          position: pos,
        });
        pos += match[0].length;
        matched = true;
        break;
      }
    }

    if (!matched) {
      throw new Error(`Unexpected character at position ${pos}: ${input[pos]}`);
    }
  }

  tokens.push({ type: 'EOF', value: '', position: pos });
  return tokens;
}

/**
 * Parser - converts tokens to AST
 */
export class DSLParser {
  private tokens: Token[] = [];
  private current = 0;

  parse(expression: string): ASTNode {
    this.tokens = tokenize(expression);
    this.current = 0;
    return this.parseExpression();
  }

  private parseExpression(): ASTNode {
    return this.parseOr();
  }

  private parseOr(): ASTNode {
    let left = this.parseAnd();

    while (this.match('LOGICAL') && this.previous().value.toUpperCase() === 'OR') {
      const right = this.parseAnd();
      left = {
        type: 'logical',
        operator: 'OR',
        left,
        right,
      };
    }

    return left;
  }

  private parseAnd(): ASTNode {
    let left = this.parseNot();

    while (this.match('LOGICAL') && this.previous().value.toUpperCase() === 'AND') {
      const right = this.parseNot();
      left = {
        type: 'logical',
        operator: 'AND',
        left,
        right,
      };
    }

    return left;
  }

  private parseNot(): ASTNode {
    if (this.match('LOGICAL') && this.previous().value.toUpperCase() === 'NOT') {
      const operand = this.parseNot();
      return {
        type: 'logical',
        operator: 'NOT',
        left: operand,
      };
    }

    return this.parseComparison();
  }

  private parseComparison(): ASTNode {
    let left = this.parsePrimary();

    if (this.match('COMPARISON')) {
      const operator = this.previous().value;
      const right = this.parsePrimary();
      return {
        type: 'comparison',
        operator: operator as ASTNode['operator'],
        left,
        right,
      };
    }

    return left;
  }

  private parsePrimary(): ASTNode {
    // Number literal
    if (this.match('NUMBER')) {
      return {
        type: 'literal',
        value: parseFloat(this.previous().value),
      };
    }

    // Parenthesized expression
    if (this.match('LPAREN')) {
      const expr = this.parseExpression();
      this.consume('RPAREN', 'Expected closing parenthesis');
      return expr;
    }

    // Identifier (variable or function call)
    if (this.match('IDENTIFIER')) {
      const name = this.previous().value;

      // Check if it's a function call
      if (this.match('LPAREN')) {
        const args: ASTNode[] = [];
        
        if (!this.check('RPAREN')) {
          do {
            args.push(this.parseExpression());
          } while (this.match('COMMA'));
        }

        this.consume('RPAREN', 'Expected closing parenthesis after function arguments');

        return {
          type: 'function',
          name,
          args,
        };
      }

      // It's a variable
      return {
        type: 'variable',
        name,
      };
    }

    throw new Error(`Unexpected token at position ${this.peek().position}: ${this.peek().value}`);
  }

  private match(...types: TokenType[]): boolean {
    for (const type of types) {
      if (this.check(type)) {
        this.advance();
        return true;
      }
    }
    return false;
  }

  private check(type: TokenType): boolean {
    if (this.isAtEnd()) return false;
    return this.peek().type === type;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.current++;
    return this.previous();
  }

  private isAtEnd(): boolean {
    return this.peek().type === 'EOF';
  }

  private peek(): Token {
    return this.tokens[this.current];
  }

  private previous(): Token {
    return this.tokens[this.current - 1];
  }

  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw new Error(`${message} at position ${this.peek().position}`);
  }
}

/**
 * Evaluator - evaluates AST against context
 */
export function evaluate(ast: ASTNode, context: EvalContext): boolean | number {
  switch (ast.type) {
    case 'literal':
      return ast.value as number;

    case 'variable':
      return resolveVariable(ast.name!, context);

    case 'comparison':
      return evaluateComparison(ast, context);

    case 'logical':
      return evaluateLogical(ast, context);

    case 'function':
      return evaluateFunction(ast, context);

    default:
      throw new Error(`Unknown AST node type: ${ast.type}`);
  }
}

function resolveVariable(name: string, context: EvalContext): number {
  // Check built-in price variables
  if (BUILTIN_VARS.includes(name)) {
    const value = context.price[name as keyof typeof context.price];
    if (value === undefined) {
      throw new Error(`Price variable '${name}' not found in context`);
    }
    return value;
  }

  // Check indicators
  if (name in context.indicators) {
    const value = context.indicators[name];
    if (value === null) {
      throw new Error(`Indicator '${name}' has null value (insufficient data)`);
    }
    return value;
  }

  throw new Error(`Unknown variable: ${name}`);
}

function evaluateComparison(ast: ASTNode, context: EvalContext): boolean {
  const left = evaluate(ast.left!, context) as number;
  const right = evaluate(ast.right!, context) as number;

  switch (ast.operator) {
    case '>': return left > right;
    case '>=': return left >= right;
    case '<': return left < right;
    case '<=': return left <= right;
    case '==': return left === right;
    case '!=': return left !== right;
    default:
      throw new Error(`Unknown comparison operator: ${ast.operator}`);
  }
}

function evaluateLogical(ast: ASTNode, context: EvalContext): boolean {
  switch (ast.operator) {
    case 'AND':
      return Boolean(evaluate(ast.left!, context)) && Boolean(evaluate(ast.right!, context));
    case 'OR':
      return Boolean(evaluate(ast.left!, context)) || Boolean(evaluate(ast.right!, context));
    case 'NOT':
      return !Boolean(evaluate(ast.left!, context));
    default:
      throw new Error(`Unknown logical operator: ${ast.operator}`);
  }
}

function evaluateFunction(ast: ASTNode, context: EvalContext): boolean | number {
  const funcName = ast.name!.toLowerCase() as DSLFunction;
  const args = ast.args || [];

  switch (funcName) {
    case 'cross_up':
      return evaluateCrossUp(args, context);
    case 'cross_down':
      return evaluateCrossDown(args, context);
    case 'highest':
      return evaluateHighest(args, context);
    case 'lowest':
      return evaluateLowest(args, context);
    case 'pct_change':
      return evaluatePctChange(args, context);
    default:
      throw new Error(`Unknown function: ${funcName}`);
  }
}

function evaluateCrossUp(args: ASTNode[], context: EvalContext): boolean {
  if (args.length !== 2) {
    throw new Error('cross_up requires exactly 2 arguments');
  }

  const currentA = evaluate(args[0], context) as number;
  const currentB = evaluate(args[1], context) as number;

  if (!context.previousIndicators) {
    return false; // Can't determine crossover without previous values
  }

  // Get previous values
  const prevContext: EvalContext = {
    ...context,
    indicators: context.previousIndicators,
    price: context.previousPrice || context.price,
  };

  try {
    const prevA = evaluate(args[0], prevContext) as number;
    const prevB = evaluate(args[1], prevContext) as number;

    // Cross up: A was below B, now A is above B
    return prevA <= prevB && currentA > currentB;
  } catch {
    return false;
  }
}

function evaluateCrossDown(args: ASTNode[], context: EvalContext): boolean {
  if (args.length !== 2) {
    throw new Error('cross_down requires exactly 2 arguments');
  }

  const currentA = evaluate(args[0], context) as number;
  const currentB = evaluate(args[1], context) as number;

  if (!context.previousIndicators) {
    return false;
  }

  const prevContext: EvalContext = {
    ...context,
    indicators: context.previousIndicators,
    price: context.previousPrice || context.price,
  };

  try {
    const prevA = evaluate(args[0], prevContext) as number;
    const prevB = evaluate(args[1], prevContext) as number;

    // Cross down: A was above B, now A is below B
    return prevA >= prevB && currentA < currentB;
  } catch {
    return false;
  }
}

function evaluateHighest(args: ASTNode[], context: EvalContext): number {
  if (args.length !== 1) {
    throw new Error('highest requires exactly 1 argument (period)');
  }

  const period = evaluate(args[0], context) as number;
  
  if (!context.history?.high || context.history.high.length < period) {
    throw new Error(`Insufficient history for highest(${period})`);
  }

  const slice = context.history.high.slice(-period);
  return Math.max(...slice);
}

function evaluateLowest(args: ASTNode[], context: EvalContext): number {
  if (args.length !== 1) {
    throw new Error('lowest requires exactly 1 argument (period)');
  }

  const period = evaluate(args[0], context) as number;
  
  if (!context.history?.low || context.history.low.length < period) {
    throw new Error(`Insufficient history for lowest(${period})`);
  }

  const slice = context.history.low.slice(-period);
  return Math.min(...slice);
}

function evaluatePctChange(args: ASTNode[], context: EvalContext): number {
  if (args.length !== 2) {
    throw new Error('pct_change requires exactly 2 arguments (value, periods)');
  }

  const currentValue = evaluate(args[0], context) as number;
  const periods = evaluate(args[1], context) as number;

  if (!context.history?.close || context.history.close.length < periods) {
    throw new Error(`Insufficient history for pct_change with ${periods} periods`);
  }

  const previousValue = context.history.close[context.history.close.length - periods];
  return ((currentValue - previousValue) / previousValue) * 100;
}

/**
 * Validator - validates DSL expression
 */
export function validate(expression: string): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: Array<{ message: string; position?: number }> = [];

  try {
    const parser = new DSLParser();
    const ast = parser.parse(expression);
    
    // Validate AST
    validateNode(ast, errors, warnings);
  } catch (error) {
    errors.push({
      message: (error as Error).message,
      suggestion: 'Check expression syntax',
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

function validateNode(
  node: ASTNode,
  errors: ValidationError[],
  warnings: Array<{ message: string; position?: number }>
): void {
  switch (node.type) {
    case 'variable':
      // Check if it's a known variable (can't fully validate without context)
      if (!BUILTIN_VARS.includes(node.name!)) {
        warnings.push({
          message: `Variable '${node.name}' is not a built-in variable. Make sure it's defined as an indicator.`,
        });
      }
      break;

    case 'function':
      if (!BUILTIN_FUNCS.includes(node.name!.toLowerCase() as DSLFunction)) {
        errors.push({
          message: `Unknown function: ${node.name}`,
          suggestion: `Available functions: ${BUILTIN_FUNCS.join(', ')}`,
        });
      }
      // Validate arguments
      node.args?.forEach(arg => validateNode(arg, errors, warnings));
      break;

    case 'comparison':
    case 'logical':
      if (node.left) validateNode(node.left, errors, warnings);
      if (node.right) validateNode(node.right, errors, warnings);
      break;
  }
}

/**
 * Main DSL Interpreter class
 */
export interface IDSLInterpreter {
  parse(expression: string): ASTNode;
  evaluate(ast: ASTNode, context: EvalContext): boolean;
  validate(expression: string): ValidationResult;
}

export class DSLInterpreter implements IDSLInterpreter {
  private parser: DSLParser;

  constructor() {
    this.parser = new DSLParser();
  }

  parse(expression: string): ASTNode {
    return this.parser.parse(expression);
  }

  evaluate(ast: ASTNode, context: EvalContext): boolean {
    const result = evaluate(ast, context);
    return Boolean(result);
  }

  validate(expression: string): ValidationResult {
    return validate(expression);
  }

  /**
   * Parse and evaluate in one step
   */
  evaluateExpression(expression: string, context: EvalContext): boolean {
    const ast = this.parse(expression);
    return this.evaluate(ast, context);
  }
}

// Singleton instance
let dslInterpreterInstance: DSLInterpreter | null = null;

export function getDSLInterpreter(): DSLInterpreter {
  if (!dslInterpreterInstance) {
    dslInterpreterInstance = new DSLInterpreter();
  }
  return dslInterpreterInstance;
}
