const PLAN_DEFS = {
  STANDARD: {
    code: 'STANDARD',
    monthlyResultsLimit: 30,
    features: {
      AI_IMPORT: true,
      INTEGRITY_BASIC: true,
      ANALYTICS_BASIC: true,
      CERTIFICATES: true,
      COLLABORATION: true,
      API_INTEGRATION: true
    }
  },
  PRO: {
    code: 'PRO',
    monthlyResultsLimit: 300,
    features: {
      AI_IMPORT: true,
      INTEGRITY_BASIC: true,
      ANALYTICS_BASIC: true,
      ANALYTICS_ADVANCED: true,
      CERTIFICATES: true,
      COLLABORATION: true,
      API_INTEGRATION: true
    }
  },
  MAX: {
    code: 'MAX',
    monthlyResultsLimit: 3000,
    features: {
      AI_IMPORT: true,
      INTEGRITY_BASIC: true,
      INTEGRITY_ADVANCED: true,
      ANALYTICS_BASIC: true,
      ANALYTICS_ADVANCED: true,
      CERTIFICATES: true,
      COLLABORATION: true,
      API_INTEGRATION: true
    }
  },
  CUSTOM: {
    code: 'CUSTOM',
    monthlyResultsLimit: null,
    features: {
      AI_IMPORT: true,
      INTEGRITY_BASIC: true,
      INTEGRITY_ADVANCED: true,
      ANALYTICS_BASIC: true,
      ANALYTICS_ADVANCED: true,
      CERTIFICATES: true,
      COLLABORATION: true,
      API_INTEGRATION: true
    }
  }
};

function getPlanDef(code) {
  return PLAN_DEFS[code] || PLAN_DEFS.CUSTOM;
}

module.exports = { PLAN_DEFS, getPlanDef };

