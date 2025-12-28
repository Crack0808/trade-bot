/**
 * DEX Trading Layout Integration Validation Script
 * 
 * Validates Task 10.1: Update DEXTradingLayout component
 * Ensures TradingView Chart Container is properly integrated
 */

import { readFileSync } from 'fs';
import { join } from 'path';

interface ValidationResult {
  passed: boolean;
  message: string;
  details?: string[];
}

class DEXIntegrationValidator {
  private dexLayoutPath: string;

  constructor() {
    this.dexLayoutPath = join(process.cwd(), 'src/components/DEXTradingLayout.tsx');
  }

  /**
   * Validate the DEX Trading Layout integration
   */
  async validate(): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];

    try {
      const dexLayoutContent = readFileSync(this.dexLayoutPath, 'utf-8');

      // Test 1: TradingView Chart Container import
      results.push(this.validateTradingViewImport(dexLayoutContent));

      // Test 2: KlineChart removal
      results.push(this.validateKlineChartRemoval(dexLayoutContent));

      // Test 3: TradingView Chart Container usage
      results.push(this.validateTradingViewUsage(dexLayoutContent));

      // Test 4: Chart configuration creation
      results.push(this.validateChartConfiguration(dexLayoutContent));

      // Test 5: Token conversion function
      results.push(this.validateTokenConversion(dexLayoutContent));

      // Test 6: Error handling
      results.push(this.validateErrorHandling(dexLayoutContent));

      // Test 7: Chart ready handling
      results.push(this.validateChartReadyHandling(dexLayoutContent));

      // Test 8: Responsive design preservation
      results.push(this.validateResponsiveDesign(dexLayoutContent));

      // Test 9: Layout preservation
      results.push(this.validateLayoutPreservation(dexLayoutContent));

      // Test 10: TypeScript types usage
      results.push(this.validateTypeScriptTypes(dexLayoutContent));

    } catch (error) {
      results.push({
        passed: false,
        message: 'Failed to read DEX Trading Layout file',
        details: [error instanceof Error ? error.message : String(error)]
      });
    }

    return results;
  }

  private validateTradingViewImport(content: string): ValidationResult {
    const hasTradingViewImport = content.includes("import { TradingViewChartContainer }");
    const hasTypesImport = content.includes("import type { ChartConfig, TokenInfo }");

    if (hasTradingViewImport && hasTypesImport) {
      return {
        passed: true,
        message: 'TradingView Chart Container and types properly imported'
      };
    }

    return {
      passed: false,
      message: 'Missing TradingView Chart Container or types import',
      details: [
        `TradingView import: ${hasTradingViewImport}`,
        `Types import: ${hasTypesImport}`
      ]
    };
  }

  private validateKlineChartRemoval(content: string): ValidationResult {
    const hasKlineImport = content.includes("import { KlineChart }");
    const hasKlineUsage = content.includes("<KlineChart");

    if (!hasKlineImport && !hasKlineUsage) {
      return {
        passed: true,
        message: 'KlineChart component successfully removed'
      };
    }

    return {
      passed: false,
      message: 'KlineChart component not fully removed',
      details: [
        `KlineChart import found: ${hasKlineImport}`,
        `KlineChart usage found: ${hasKlineUsage}`
      ]
    };
  }

  private validateTradingViewUsage(content: string): ValidationResult {
    const hasTradingViewUsage = content.includes("<TradingViewChartContainer");
    const hasConfigProp = content.includes("config={createChartConfig()}");
    const hasTokenProps = content.includes("tokenIn={convertToTokenInfo(selectedToken)}");
    const hasSymbolProp = content.includes("symbol={`${selectedToken.symbol}/${baseToken.symbol}`}");

    if (hasTradingViewUsage && hasConfigProp && hasTokenProps && hasSymbolProp) {
      return {
        passed: true,
        message: 'TradingView Chart Container properly used with all required props'
      };
    }

    return {
      passed: false,
      message: 'TradingView Chart Container missing required props',
      details: [
        `TradingView usage: ${hasTradingViewUsage}`,
        `Config prop: ${hasConfigProp}`,
        `Token props: ${hasTokenProps}`,
        `Symbol prop: ${hasSymbolProp}`
      ]
    };
  }

  private validateChartConfiguration(content: string): ValidationResult {
    const hasCreateChartConfig = content.includes("const createChartConfig = (): ChartConfig =>");
    const hasFeatures = content.includes("features: {");
    const hasTheme = content.includes("theme: 'dark'");

    if (hasCreateChartConfig && hasFeatures && hasTheme) {
      return {
        passed: true,
        message: 'Chart configuration function properly implemented'
      };
    }

    return {
      passed: false,
      message: 'Chart configuration function incomplete',
      details: [
        `createChartConfig function: ${hasCreateChartConfig}`,
        `Features configuration: ${hasFeatures}`,
        `Theme configuration: ${hasTheme}`
      ]
    };
  }

  private validateTokenConversion(content: string): ValidationResult {
    const hasConvertFunction = content.includes("const convertToTokenInfo = (token: Token): TokenInfo =>");
    const hasVerifiedField = content.includes("verified: false");

    if (hasConvertFunction && hasVerifiedField) {
      return {
        passed: true,
        message: 'Token conversion function properly implemented'
      };
    }

    return {
      passed: false,
      message: 'Token conversion function incomplete',
      details: [
        `Convert function: ${hasConvertFunction}`,
        `Verified field: ${hasVerifiedField}`
      ]
    };
  }

  private validateErrorHandling(content: string): ValidationResult {
    const hasChartError = content.includes("const [chartError, setChartError] = useState<string | null>(null)");
    const hasHandleChartError = content.includes("const handleChartError = (error: Error) =>");
    const hasErrorDisplay = content.includes("图表加载失败: {chartError}");

    if (hasChartError && hasHandleChartError && hasErrorDisplay) {
      return {
        passed: true,
        message: 'Chart error handling properly implemented'
      };
    }

    return {
      passed: false,
      message: 'Chart error handling incomplete',
      details: [
        `Chart error state: ${hasChartError}`,
        `Error handler: ${hasHandleChartError}`,
        `Error display: ${hasErrorDisplay}`
      ]
    };
  }

  private validateChartReadyHandling(content: string): ValidationResult {
    const hasHandleChartReady = content.includes("const handleChartReady = () =>");
    const hasOnChartReady = content.includes("onChartReady={handleChartReady}");

    if (hasHandleChartReady && hasOnChartReady) {
      return {
        passed: true,
        message: 'Chart ready handling properly implemented'
      };
    }

    return {
      passed: false,
      message: 'Chart ready handling incomplete',
      details: [
        `Chart ready handler: ${hasHandleChartReady}`,
        `onChartReady prop: ${hasOnChartReady}`
      ]
    };
  }

  private validateResponsiveDesign(content: string): ValidationResult {
    const hasResponsiveProp = content.includes("responsive={true}");
    const hasMinHeight = content.includes("minHeight={300}");

    if (hasResponsiveProp && hasMinHeight) {
      return {
        passed: true,
        message: 'Responsive design configuration preserved'
      };
    }

    return {
      passed: false,
      message: 'Responsive design configuration incomplete',
      details: [
        `Responsive prop: ${hasResponsiveProp}`,
        `Min height: ${hasMinHeight}`
      ]
    };
  }

  private validateLayoutPreservation(content: string): ValidationResult {
    const hasLeftSidebar = content.includes("w-16 bg-gray-800 border-r border-gray-700");
    const hasTopBar = content.includes("h-14 bg-gray-800 border-b border-gray-700");
    const hasRightPanel = content.includes("w-80 bg-gray-800 border-l border-gray-700");
    const hasBottomPanel = content.includes("h-48 bg-gray-800 border-t border-gray-700");

    if (hasLeftSidebar && hasTopBar && hasRightPanel && hasBottomPanel) {
      return {
        passed: true,
        message: 'Original layout structure preserved'
      };
    }

    return {
      passed: false,
      message: 'Layout structure not fully preserved',
      details: [
        `Left sidebar: ${hasLeftSidebar}`,
        `Top bar: ${hasTopBar}`,
        `Right panel: ${hasRightPanel}`,
        `Bottom panel: ${hasBottomPanel}`
      ]
    };
  }

  private validateTypeScriptTypes(content: string): ValidationResult {
    const hasChartConfigType = content.includes(": ChartConfig");
    const hasTokenInfoType = content.includes(": TokenInfo");
    const hasErrorType = content.includes("(error: Error)");

    if (hasChartConfigType && hasTokenInfoType && hasErrorType) {
      return {
        passed: true,
        message: 'TypeScript types properly used'
      };
    }

    return {
      passed: false,
      message: 'TypeScript types incomplete',
      details: [
        `ChartConfig type: ${hasChartConfigType}`,
        `TokenInfo type: ${hasTokenInfoType}`,
        `Error type: ${hasErrorType}`
      ]
    };
  }
}

/**
 * Main validation function
 */
async function validateDEXIntegration(): Promise<void> {
  console.log('🔍 Validating DEX Trading Layout Integration (Task 10.1)...\n');

  const validator = new DEXIntegrationValidator();
  const results = await validator.validate();

  let passedCount = 0;
  let totalCount = results.length;

  results.forEach((result, index) => {
    const status = result.passed ? '✅' : '❌';
    console.log(`${status} Test ${index + 1}: ${result.message}`);
    
    if (result.details && result.details.length > 0) {
      result.details.forEach(detail => {
        console.log(`   ${result.passed ? '→' : '✗'} ${detail}`);
      });
    }
    
    if (result.passed) {
      passedCount++;
    }
    
    console.log('');
  });

  // Summary
  console.log('📊 Validation Summary:');
  console.log(`   Passed: ${passedCount}/${totalCount} tests`);
  console.log(`   Success Rate: ${((passedCount / totalCount) * 100).toFixed(1)}%`);

  if (passedCount === totalCount) {
    console.log('\n🎉 All tests passed! DEX Trading Layout integration is complete.');
    console.log('✅ Task 10.1: Update DEXTradingLayout component - COMPLETED');
  } else {
    console.log(`\n⚠️  ${totalCount - passedCount} test(s) failed. Please review the integration.`);
    process.exit(1);
  }
}

// Run validation if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  validateDEXIntegration().catch(error => {
    console.error('❌ Validation failed:', error);
    process.exit(1);
  });
}

export { validateDEXIntegration, DEXIntegrationValidator };