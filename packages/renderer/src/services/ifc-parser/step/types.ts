/**
 * STEP Parser - Token Types
 *
 * Tokens produced by the STEP tokenizer
 */

export enum TokenType {
  // Keywords
  ISO = 'ISO',
  HEADER = 'HEADER',
  DATA = 'DATA',
  ENDSEC = 'ENDSEC',
  END = 'END',

  // Literals
  INTEGER = 'INTEGER',
  REAL = 'REAL',
  STRING = 'STRING',
  ENUM = 'ENUM',
  BINARY = 'BINARY',

  // Special values
  NULL = 'NULL',           // $
  DERIVED = 'DERIVED',     // *
  TRUE = 'TRUE',           // .T.
  FALSE = 'FALSE',         // .F.
  UNKNOWN = 'UNKNOWN',     // .U.

  // References
  ENTITY_REF = 'ENTITY_REF',  // #123

  // Identifiers
  IDENTIFIER = 'IDENTIFIER',   // Type names like IFCWALL

  // Punctuation
  LPAREN = 'LPAREN',       // (
  RPAREN = 'RPAREN',       // )
  COMMA = 'COMMA',         // ,
  SEMICOLON = 'SEMICOLON', // ;
  EQUALS = 'EQUALS',       // =

  // End of file
  EOF = 'EOF',

  // Error
  ERROR = 'ERROR'
}

export interface Token {
  type: TokenType;
  value: string | number | boolean | null;
  line: number;
  column: number;
}

/**
 * Tokenizer state
 */
export interface TokenizerState {
  source: string;
  pos: number;
  line: number;
  column: number;
  length: number;
}
