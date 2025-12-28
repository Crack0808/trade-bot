#!/usr/bin/env tsx

/**
 * Checkpoint Validation Script
 * 
 * 运行基础组件验证检查点
 * 使用方法: npm run validate:checkpoint
 */

import { validateBasicComponents, quickHealthCheck } from '../utils/componentValidator.js';

async function main() {
  console.log('🔍 TradingView Integration - Basic Components Checkpoint');
  console.log('=' .repeat(60));
  console.log();

  try {
    // 首先运行快速健康检查
    console.log('Phase 1: Quick Health Check');
    console.log('-'.repeat(30));
    
    const healthCheckPassed = await quickHealthCheck();
    
    if (!healthCheckPassed) {
      console.log('\n❌ Quick health check failed. Aborting full validation.');
      process.exit(1);
    }

    console.log('\n✅ Quick health check passed. Proceeding with full validation...\n');

    // 运行完整验证
    console.log('Phase 2: Full Component Validation');
    console.log('-'.repeat(30));
    
    const report = await validateBasicComponents();

    console.log('\n' + '='.repeat(60));
    console.log('📊 CHECKPOINT VALIDATION REPORT');
    console.log('='.repeat(60));

    // 显示详细结果
    console.log('\n📋 Detailed Results:');
    report.results.forEach((result, index) => {
      const emoji = result.status === 'pass' ? '✅' : result.status === 'warning' ? '⚠️' : '❌';
      console.log(`\n${index + 1}. ${emoji} ${result.component}`);
      console.log(`   Status: ${result.status.toUpperCase()}`);
      console.log(`   Message: ${result.message}`);
      
      if (result.details) {
        console.log(`   Details: ${JSON.stringify(result.details, null, 2)}`);
      }
    });

    // 显示总结
    console.log('\n📈 Summary:');
    console.log(`   ✅ Passed: ${report.summary.passed}/${report.summary.total}`);
    console.log(`   ❌ Failed: ${report.summary.failed}/${report.summary.total}`);
    console.log(`   ⚠️  Warnings: ${report.summary.warnings}/${report.summary.total}`);
    console.log(`   🎯 Overall: ${report.overall.toUpperCase()}`);

    // 显示建议
    console.log('\n💡 Recommendations:');
    
    if (report.overall === 'pass') {
      console.log('   🎉 All basic components are working correctly!');
      console.log('   ✨ Ready to proceed with Price Oracle implementation.');
      console.log('   📈 Consider running integration tests for end-to-end validation.');
    } else if (report.overall === 'warning') {
      console.log('   ⚠️  Some components have warnings but are functional.');
      console.log('   🔧 Review warning details and consider improvements.');
      console.log('   ✅ Safe to proceed with caution.');
    } else {
      console.log('   ❌ Critical issues found in basic components.');
      console.log('   🛠️  Fix failed components before proceeding.');
      console.log('   🔄 Re-run validation after fixes.');
    }

    // 显示下一步
    console.log('\n🚀 Next Steps:');
    console.log('   1. Review any failed or warning components');
    console.log('   2. Run integration tests if available');
    console.log('   3. Proceed to Task 5: Price Oracle implementation');
    console.log('   4. Continue with UDF Datafeed API development');

    console.log('\n' + '='.repeat(60));
    console.log(`⏰ Validation completed at: ${new Date().toLocaleString()}`);
    console.log('='.repeat(60));

    // 设置退出码
    if (report.overall === 'fail') {
      process.exit(1);
    } else {
      process.exit(0);
    }

  } catch (error) {
    console.error('\n❌ Validation script failed:');
    console.error(error);
    process.exit(1);
  }
}

// 运行脚本 - ES module compatible
main().catch(console.error);

export { main as validateCheckpoint };