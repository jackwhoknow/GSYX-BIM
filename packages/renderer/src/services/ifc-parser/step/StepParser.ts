/**
 * STEP Parser
 *
 * Parses STEP/EXPRESS format files (ISO 10303-21) into a structured representation.
 * This is the foundation for parsing IFC files.
 */

import { StepTokenizer } from './StepTokenizer';
import { Token, TokenType } from './types';
import {
  StepEntity,
  StepValue,
  StepEnum,
  StepReference,
  StepTypedValue,
  StepFile,
  StepHeader,
  ProgressCallback
} from '../types';

export class StepParser {
  private tokenizer!: StepTokenizer;
  private entities: Map<number, StepEntity> = new Map();
  private typeIndex: Map<string, number[]> = new Map();
  private header: StepHeader = {};
  private schema: string = 'IFC4';
  private onProgress?: ProgressCallback;

  /**
   * Parse STEP file content
   */
  parse(source: string, onProgress?: ProgressCallback): StepFile {
    this.onProgress = onProgress;
    this.entities.clear();
    this.typeIndex.clear();
    this.header = {};
    this.schema = 'IFC4';

    this.tokenizer = new StepTokenizer(source);

    this.reportProgress('tokenizing', 0, 100, 'Starting STEP parsing...');

    try {
      this.parseFile();
    } catch (error) {
      const pos = this.tokenizer.getPosition();
      throw new Error(`Parse error at line ${pos.line}, column ${pos.column}: ${error}`);
    }

    this.reportProgress('parsing', 100, 100, `Parsed ${this.entities.size} entities`);

    return {
      header: this.header,
      schema: this.schema,
      entities: this.entities,
      typeIndex: this.typeIndex
    };
  }

  /**
   * Parse a STEP file from ArrayBuffer
   */
  parseBuffer(buffer: ArrayBuffer, onProgress?: ProgressCallback): StepFile {
    const decoder = new TextDecoder('utf-8');
    const source = decoder.decode(buffer);
    return this.parse(source, onProgress);
  }

  /**
   * Parse the entire STEP file structure
   */
  private parseFile(): void {
    // Optional: ISO-10303-21 header line
    if (this.tokenizer.peek().type === TokenType.ISO) {
      this.tokenizer.next();
      this.expect(TokenType.SEMICOLON);
    }

    // Parse HEADER section
    if (this.tokenizer.peek().type === TokenType.HEADER) {
      this.parseHeader();
    }

    // Parse DATA section
    if (this.tokenizer.peek().type === TokenType.DATA) {
      this.parseData();
    }

    // Optional: END-ISO-10303-21 footer
    if (this.tokenizer.peek().type === TokenType.END) {
      this.tokenizer.next();
      // Skip the rest of the END line
      while (!this.tokenizer.isEOF() && this.tokenizer.peek().type !== TokenType.SEMICOLON) {
        this.tokenizer.next();
      }
      if (this.tokenizer.peek().type === TokenType.SEMICOLON) {
        this.tokenizer.next();
      }
    }
  }

  /**
   * Parse the HEADER section
   */
  private parseHeader(): void {
    this.expect(TokenType.HEADER);
    this.expect(TokenType.SEMICOLON);

    while (
      !this.tokenizer.isEOF() &&
      this.tokenizer.peek().type !== TokenType.ENDSEC
    ) {
      const token = this.tokenizer.peek();

      if (token.type === TokenType.IDENTIFIER) {
        const entityType = (token.value as string).toUpperCase();
        this.tokenizer.next();
        this.expect(TokenType.LPAREN);
        const attributes = this.parseAttributeList();
        this.expect(TokenType.RPAREN);
        this.expect(TokenType.SEMICOLON);

        this.processHeaderEntity(entityType, attributes);
      } else {
        // Skip unknown tokens in header
        this.tokenizer.next();
      }
    }

    this.expect(TokenType.ENDSEC);
    this.expect(TokenType.SEMICOLON);
  }

  /**
   * Process header entity
   */
  private processHeaderEntity(type: string, attributes: StepValue[]): void {
    switch (type) {
      case 'FILE_DESCRIPTION':
        if (Array.isArray(attributes[0])) {
          this.header.fileDescription = attributes[0] as string[];
        }
        break;

      case 'FILE_NAME':
        this.header.fileName = attributes[0] as string;
        this.header.timestamp = attributes[1] as string;
        if (Array.isArray(attributes[2]) && attributes[2].length > 0) {
          this.header.author = attributes[2][0] as string;
        }
        if (Array.isArray(attributes[3]) && attributes[3].length > 0) {
          this.header.organization = attributes[3][0] as string;
        }
        this.header.application = attributes[6] as string;
        break;

      case 'FILE_SCHEMA':
        if (Array.isArray(attributes[0])) {
          this.header.fileSchema = attributes[0] as string[];
          // Extract IFC schema version
          for (const schema of this.header.fileSchema) {
            if (typeof schema === 'string') {
              if (schema.includes('IFC4')) {
                this.schema = 'IFC4';
              } else if (schema.includes('IFC2X3')) {
                this.schema = 'IFC2X3';
              } else if (schema.includes('IFC2X2')) {
                this.schema = 'IFC2X2';
              }
            }
          }
        }
        break;
    }
  }

  /**
   * Parse the DATA section
   */
  private parseData(): void {
    this.expect(TokenType.DATA);
    this.expect(TokenType.SEMICOLON);

    let entityCount = 0;
    const startTime = Date.now();

    while (
      !this.tokenizer.isEOF() &&
      this.tokenizer.peek().type !== TokenType.ENDSEC
    ) {
      const entity = this.parseEntity();
      if (entity) {
        this.entities.set(entity.id, entity);

        // Update type index
        const typeList = this.typeIndex.get(entity.type) || [];
        typeList.push(entity.id);
        this.typeIndex.set(entity.type, typeList);

        entityCount++;

        // Report progress every 1000 entities
        if (entityCount % 1000 === 0) {
          const elapsed = Date.now() - startTime;
          this.reportProgress(
            'parsing',
            entityCount,
            entityCount + 1000, // Estimate
            `Parsing entities... (${entityCount} in ${elapsed}ms)`
          );
        }
      }
    }

    this.expect(TokenType.ENDSEC);
    this.expect(TokenType.SEMICOLON);
  }

  /**
   * Parse a single entity definition
   * Format: #123=IFCWALL(attr1,attr2,...);
   */
  private parseEntity(): StepEntity | null {
    // Entity reference
    if (this.tokenizer.peek().type !== TokenType.ENTITY_REF) {
      // Skip unexpected token
      this.tokenizer.next();
      return null;
    }

    const refToken = this.tokenizer.next();
    const id = refToken.value as number;

    this.expect(TokenType.EQUALS);

    // Entity type
    if (this.tokenizer.peek().type !== TokenType.IDENTIFIER) {
      // Skip to next semicolon
      while (!this.tokenizer.isEOF() && this.tokenizer.peek().type !== TokenType.SEMICOLON) {
        this.tokenizer.next();
      }
      if (this.tokenizer.peek().type === TokenType.SEMICOLON) {
        this.tokenizer.next();
      }
      return null;
    }

    const typeToken = this.tokenizer.next();
    const type = (typeToken.value as string).toUpperCase();

    this.expect(TokenType.LPAREN);
    const attributes = this.parseAttributeList();
    this.expect(TokenType.RPAREN);
    this.expect(TokenType.SEMICOLON);

    return { id, type, attributes };
  }

  /**
   * Parse a comma-separated list of attributes
   */
  private parseAttributeList(): StepValue[] {
    const attributes: StepValue[] = [];

    if (this.tokenizer.peek().type === TokenType.RPAREN) {
      return attributes;
    }

    attributes.push(this.parseAttribute());

    while (this.tokenizer.peek().type === TokenType.COMMA) {
      this.tokenizer.next(); // Skip comma
      attributes.push(this.parseAttribute());
    }

    return attributes;
  }

  /**
   * Parse a single attribute value
   */
  private parseAttribute(): StepValue {
    const token = this.tokenizer.peek();

    switch (token.type) {
      case TokenType.NULL:
        this.tokenizer.next();
        return null;

      case TokenType.DERIVED:
        this.tokenizer.next();
        return '*';

      case TokenType.INTEGER:
      case TokenType.REAL:
        this.tokenizer.next();
        return token.value as number;

      case TokenType.STRING:
        this.tokenizer.next();
        return token.value as string;

      case TokenType.TRUE:
        this.tokenizer.next();
        return true;

      case TokenType.FALSE:
        this.tokenizer.next();
        return false;

      case TokenType.UNKNOWN:
        this.tokenizer.next();
        return null;

      case TokenType.ENUM:
        this.tokenizer.next();
        return { type: 'enum', value: token.value as string } as StepEnum;

      case TokenType.ENTITY_REF:
        this.tokenizer.next();
        return { type: 'ref', id: token.value as number } as StepReference;

      case TokenType.LPAREN:
        // Nested list
        this.tokenizer.next();
        const list = this.parseAttributeList();
        this.expect(TokenType.RPAREN);
        return list;

      case TokenType.IDENTIFIER:
        // Typed value like IFCLABEL('text')
        return this.parseTypedValue();

      case TokenType.BINARY:
        this.tokenizer.next();
        return token.value as string;

      default:
        // Unknown or error - return null
        this.tokenizer.next();
        return null;
    }
  }

  /**
   * Parse a typed value like IFCLABEL('text') or IFCREAL(1.5)
   */
  private parseTypedValue(): StepTypedValue {
    const typeToken = this.tokenizer.next();
    const typeName = (typeToken.value as string).toUpperCase();

    this.expect(TokenType.LPAREN);
    const value = this.parseAttribute();
    this.expect(TokenType.RPAREN);

    return { type: 'typed', typeName, value };
  }

  /**
   * Expect a specific token type
   */
  private expect(type: TokenType): Token {
    const token = this.tokenizer.peek();
    if (token.type !== type) {
      const pos = this.tokenizer.getPosition();
      throw new Error(
        `Expected ${type} but got ${token.type} at line ${pos.line}, column ${pos.column}`
      );
    }
    return this.tokenizer.next();
  }

  /**
   * Report parsing progress
   */
  private reportProgress(
    stage: 'tokenizing' | 'parsing' | 'schema' | 'geometry' | 'meshing' | 'complete',
    current: number,
    total: number,
    message: string
  ): void {
    if (this.onProgress) {
      this.onProgress({ stage, current, total, message });
    }
  }

  // ==========================================================================
  // Utility methods for working with parsed entities
  // ==========================================================================

  /**
   * Get an entity by ID
   */
  static getEntity(file: StepFile, id: number): StepEntity | undefined {
    return file.entities.get(id);
  }

  /**
   * Get all entities of a specific type
   */
  static getEntitiesByType(file: StepFile, type: string): StepEntity[] {
    const ids = file.typeIndex.get(type.toUpperCase()) || [];
    return ids.map(id => file.entities.get(id)!).filter(e => e !== undefined);
  }

  /**
   * Resolve an entity reference
   */
  static resolveRef(file: StepFile, ref: StepValue): StepEntity | null {
    if (ref && typeof ref === 'object' && 'type' in ref && ref.type === 'ref') {
      return file.entities.get((ref as StepReference).id) || null;
    }
    return null;
  }

  /**
   * Check if a value is a reference
   */
  static isRef(value: StepValue): value is StepReference {
    return value !== null && typeof value === 'object' && 'type' in value && value.type === 'ref';
  }

  /**
   * Check if a value is an enum
   */
  static isEnum(value: StepValue): value is StepEnum {
    return value !== null && typeof value === 'object' && 'type' in value && value.type === 'enum';
  }

  /**
   * Check if a value is a typed value
   */
  static isTypedValue(value: StepValue): value is StepTypedValue {
    return value !== null && typeof value === 'object' && 'type' in value && value.type === 'typed';
  }

  /**
   * Extract the inner value from a typed value or return as-is
   */
  static unwrapValue(value: StepValue): StepValue {
    if (StepParser.isTypedValue(value)) {
      return value.value;
    }
    return value;
  }

  /**
   * Get a string value, unwrapping typed values if needed
   */
  static getString(value: StepValue): string | null {
    const unwrapped = StepParser.unwrapValue(value);
    if (typeof unwrapped === 'string') {
      return unwrapped;
    }
    return null;
  }

  /**
   * Get a number value, unwrapping typed values if needed
   */
  static getNumber(value: StepValue): number | null {
    const unwrapped = StepParser.unwrapValue(value);
    if (typeof unwrapped === 'number') {
      return unwrapped;
    }
    return null;
  }

  /**
   * Get a reference ID, unwrapping if needed
   */
  static getRefId(value: StepValue): number | null {
    if (StepParser.isRef(value)) {
      return value.id;
    }
    return null;
  }

  /**
   * Get an enum value string
   */
  static getEnumValue(value: StepValue): string | null {
    if (StepParser.isEnum(value)) {
      return value.value;
    }
    return null;
  }

  /**
   * Get an array of values
   */
  static getArray(value: StepValue): StepValue[] {
    if (Array.isArray(value)) {
      return value;
    }
    return [];
  }

  /**
   * Get an array of numbers
   */
  static getNumberArray(value: StepValue): number[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value
      .map(v => StepParser.getNumber(v))
      .filter((n): n is number => n !== null);
  }

  /**
   * Get an array of reference IDs
   */
  static getRefIdArray(value: StepValue): number[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value
      .map(v => StepParser.getRefId(v))
      .filter((n): n is number => n !== null);
  }
}
