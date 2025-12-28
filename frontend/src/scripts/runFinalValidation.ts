#!/usr/bin/env node

/**
 * Final Validation Runner
 * Executes the final checkpoint validation
 */

import { runFinalCheckpoint } from './validateFinalCheckpoint.js';

async function main() {
  try {
    const results = await runFinalCheckpoint();
    
    // Exit with appropriate code
    process.exit(results.overall ? 0 : 1);
  } catch (error) {
    console.error('❌ Validation failed with error:', error);
    process.exit(1);
  }
}

main();