/**
 * STEP Tokenizer
 *
 * Lexical analyzer for STEP/EXPRESS format (ISO 10303-21)
 * Used by IFC files which follow STEP format conventions
 */

import { Token, TokenType, TokenizerState } from './types';

export class StepTokenizer {
  private state: TokenizerState;
  private peeked: Token | null = null;

  constructor(source: string) {
    this.state = {
      source,
      pos: 0,
      line: 1,
      column: 1,
      length: source.length
    };
  }

  /**
   * Get the next token without consuming it
   */
  peek(): Token {
    if (this.peeked === null) {
      this.peeked = this.nextToken();
    }
    return this.peeked;
  }

  /**
   * Consume and return the next token
   */
  next(): Token {
    if (this.peeked !== null) {
      const token = this.peeked;
      this.peeked = null;
      return token;
    }
    return this.nextToken();
  }

  /**
   * Check if we've reached the end
   */
  isEOF(): boolean {
    return this.peek().type === TokenType.EOF;
  }

  /**
   * Internal: read the next token
   */
  private nextToken(): Token {
    this.skipWhitespaceAndComments();

    if (this.state.pos >= this.state.length) {
      return this.makeToken(TokenType.EOF, null);
    }

    const ch = this.currentChar();
    const startLine = this.state.line;
    const startColumn = this.state.column;

    // Single character tokens
    switch (ch) {
      case '(':
        this.advance();
        return { type: TokenType.LPAREN, value: '(', line: startLine, column: startColumn };
      case ')':
        this.advance();
        return { type: TokenType.RPAREN, value: ')', line: startLine, column: startColumn };
      case ',':
        this.advance();
        return { type: TokenType.COMMA, value: ',', line: startLine, column: startColumn };
      case ';':
        this.advance();
        return { type: TokenType.SEMICOLON, value: ';', line: startLine, column: startColumn };
      case '=':
        this.advance();
        return { type: TokenType.EQUALS, value: '=', line: startLine, column: startColumn };
      case '$':
        this.advance();
        return { type: TokenType.NULL, value: null, line: startLine, column: startColumn };
      case '*':
        this.advance();
        return { type: TokenType.DERIVED, value: '*', line: startLine, column: startColumn };
    }

    // Entity reference (#123)
    if (ch === '#') {
      return this.readEntityRef();
    }

    // String literal ('...')
    if (ch === "'") {
      return this.readString();
    }

    // Enumeration or boolean (.ENUM. or .T. or .F.)
    if (ch === '.') {
      return this.readEnumOrBoolean();
    }

    // Binary literal ("...")
    if (ch === '"') {
      return this.readBinary();
    }

    // Number (integer or real)
    if (this.isDigit(ch) || ch === '-' || ch === '+') {
      return this.readNumber();
    }

    // Identifier or keyword
    if (this.isAlpha(ch) || ch === '_') {
      return this.readIdentifierOrKeyword();
    }

    // Unknown character
    this.advance();
    return { type: TokenType.ERROR, value: ch, line: startLine, column: startColumn };
  }

  /**
   * Read an entity reference (#123)
   */
  private readEntityRef(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    this.advance(); // Skip '#'

    let numStr = '';
    while (this.state.pos < this.state.length && this.isDigit(this.currentChar())) {
      numStr += this.currentChar();
      this.advance();
    }

    if (numStr.length === 0) {
      return { type: TokenType.ERROR, value: '#', line: startLine, column: startColumn };
    }

    return {
      type: TokenType.ENTITY_REF,
      value: parseInt(numStr, 10),
      line: startLine,
      column: startColumn
    };
  }

  /**
   * Read a string literal ('...')
   * STEP strings use '' to escape single quotes
   */
  private readString(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    this.advance(); // Skip opening quote

    let value = '';
    while (this.state.pos < this.state.length) {
      const ch = this.currentChar();

      if (ch === "'") {
        this.advance();
        // Check for escaped quote ('')
        if (this.currentChar() === "'") {
          value += "'";
          this.advance();
        } else {
          // End of string
          break;
        }
      } else {
        value += ch;
        if (ch === '\n') {
          this.state.line++;
          this.state.column = 1;
        }
        this.advance();
      }
    }

    // Decode ISO-8859-1/UTF-8 escape sequences if needed
    value = this.decodeStepString(value);

    return { type: TokenType.STRING, value, line: startLine, column: startColumn };
  }

  /**
   * Decode STEP string escape sequences
   * \X\HH - ISO 8859-1 character
   * \X2\XXXX\X0\ - UTF-16 characters
   * \S\X - ISO 8859-1 with high bit set
   * \P\X\ - page directive
   */
  private decodeStepString(str: string): string {
    // Handle \X2\ UTF-16 sequences
    str = str.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_, hex) => {
      let result = '';
      for (let i = 0; i < hex.length; i += 4) {
        const code = parseInt(hex.substring(i, i + 4), 16);
        result += String.fromCharCode(code);
      }
      return result;
    });

    // Handle \X\ ISO-8859-1 sequences
    str = str.replace(/\\X\\([0-9A-Fa-f]{2})/g, (_, hex) => {
      return String.fromCharCode(parseInt(hex, 16));
    });

    // Handle \S\ sequences (add 128 to the character)
    str = str.replace(/\\S\\(.)/g, (_, ch) => {
      return String.fromCharCode(ch.charCodeAt(0) + 128);
    });

    // Handle escaped backslash
    str = str.replace(/\\\\/g, '\\');

    return str;
  }

  /**
   * Read an enumeration or boolean (.ENUM. or .T. or .F.)
   */
  private readEnumOrBoolean(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    this.advance(); // Skip first '.'

    let value = '';
    while (this.state.pos < this.state.length && this.currentChar() !== '.') {
      value += this.currentChar();
      this.advance();
    }

    if (this.currentChar() === '.') {
      this.advance(); // Skip closing '.'
    }

    // Check for boolean values
    if (value === 'T') {
      return { type: TokenType.TRUE, value: true, line: startLine, column: startColumn };
    }
    if (value === 'F') {
      return { type: TokenType.FALSE, value: false, line: startLine, column: startColumn };
    }
    if (value === 'U') {
      return { type: TokenType.UNKNOWN, value: null, line: startLine, column: startColumn };
    }

    return { type: TokenType.ENUM, value, line: startLine, column: startColumn };
  }

  /**
   * Read a binary literal ("...")
   */
  private readBinary(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    this.advance(); // Skip opening quote

    let value = '';
    while (this.state.pos < this.state.length && this.currentChar() !== '"') {
      value += this.currentChar();
      this.advance();
    }

    if (this.currentChar() === '"') {
      this.advance();
    }

    return { type: TokenType.BINARY, value, line: startLine, column: startColumn };
  }

  /**
   * Read a number (integer or real)
   */
  private readNumber(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    let numStr = '';

    // Optional sign
    if (this.currentChar() === '-' || this.currentChar() === '+') {
      numStr += this.currentChar();
      this.advance();
    }

    // Integer part
    while (this.state.pos < this.state.length && this.isDigit(this.currentChar())) {
      numStr += this.currentChar();
      this.advance();
    }

    let isReal = false;

    // Decimal part
    if (this.currentChar() === '.') {
      isReal = true;
      numStr += '.';
      this.advance();
      while (this.state.pos < this.state.length && this.isDigit(this.currentChar())) {
        numStr += this.currentChar();
        this.advance();
      }
    }

    // Exponent part
    if (this.currentChar() === 'E' || this.currentChar() === 'e') {
      isReal = true;
      numStr += this.currentChar();
      this.advance();
      if (this.currentChar() === '-' || this.currentChar() === '+') {
        numStr += this.currentChar();
        this.advance();
      }
      while (this.state.pos < this.state.length && this.isDigit(this.currentChar())) {
        numStr += this.currentChar();
        this.advance();
      }
    }

    const value = isReal ? parseFloat(numStr) : parseInt(numStr, 10);
    return {
      type: isReal ? TokenType.REAL : TokenType.INTEGER,
      value,
      line: startLine,
      column: startColumn
    };
  }

  /**
   * Read an identifier or keyword
   */
  private readIdentifierOrKeyword(): Token {
    const startLine = this.state.line;
    const startColumn = this.state.column;

    let value = '';
    while (
      this.state.pos < this.state.length &&
      (this.isAlphaNumeric(this.currentChar()) || this.currentChar() === '_')
    ) {
      value += this.currentChar();
      this.advance();
    }

    const upper = value.toUpperCase();

    // Check for keywords
    switch (upper) {
      case 'HEADER':
        return { type: TokenType.HEADER, value: upper, line: startLine, column: startColumn };
      case 'DATA':
        return { type: TokenType.DATA, value: upper, line: startLine, column: startColumn };
      case 'ENDSEC':
        return { type: TokenType.ENDSEC, value: upper, line: startLine, column: startColumn };
    }

    // Check for ISO line
    if (upper.startsWith('ISO')) {
      return { type: TokenType.ISO, value: upper, line: startLine, column: startColumn };
    }

    // Check for END-ISO line
    if (upper === 'END') {
      // Look ahead for -ISO
      const remainingStart = this.state.pos;
      if (this.state.source.substring(remainingStart, remainingStart + 4).toUpperCase() === '-ISO') {
        this.state.pos += 4;
        this.state.column += 4;
        return { type: TokenType.END, value: 'END-ISO', line: startLine, column: startColumn };
      }
      return { type: TokenType.END, value: 'END', line: startLine, column: startColumn };
    }

    // Regular identifier (typically IFC type names)
    return { type: TokenType.IDENTIFIER, value: upper, line: startLine, column: startColumn };
  }

  /**
   * Skip whitespace and comments
   */
  private skipWhitespaceAndComments(): void {
    while (this.state.pos < this.state.length) {
      const ch = this.currentChar();

      // Whitespace
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        this.advance();
        continue;
      }

      // Newline
      if (ch === '\n') {
        this.state.line++;
        this.state.column = 0;
        this.advance();
        continue;
      }

      // Comment /* ... */
      if (ch === '/' && this.peekChar() === '*') {
        this.advance(); // /
        this.advance(); // *
        while (this.state.pos < this.state.length) {
          if (this.currentChar() === '*' && this.peekChar() === '/') {
            this.advance(); // *
            this.advance(); // /
            break;
          }
          if (this.currentChar() === '\n') {
            this.state.line++;
            this.state.column = 0;
          }
          this.advance();
        }
        continue;
      }

      break;
    }
  }

  /**
   * Get current character
   */
  private currentChar(): string {
    return this.state.source[this.state.pos] || '';
  }

  /**
   * Peek next character
   */
  private peekChar(): string {
    return this.state.source[this.state.pos + 1] || '';
  }

  /**
   * Advance position
   */
  private advance(): void {
    this.state.pos++;
    this.state.column++;
  }

  /**
   * Create a token at current position
   */
  private makeToken(type: TokenType, value: string | number | null): Token {
    return {
      type,
      value,
      line: this.state.line,
      column: this.state.column
    };
  }

  /**
   * Character type checks
   */
  private isDigit(ch: string): boolean {
    return ch >= '0' && ch <= '9';
  }

  private isAlpha(ch: string): boolean {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
  }

  private isAlphaNumeric(ch: string): boolean {
    return this.isAlpha(ch) || this.isDigit(ch);
  }

  /**
   * Get current position info for error reporting
   */
  getPosition(): { line: number; column: number } {
    return { line: this.state.line, column: this.state.column };
  }
}
