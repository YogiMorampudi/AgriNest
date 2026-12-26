const { withAndroidManifest } = require("expo/config-plugins");

const UPI_PACKAGES = [
  "com.google.android.apps.nbu.paisa.user", // Google Pay
  "com.phonepe.app", // PhonePe
  "net.one97.paytm", // Paytm
  "in.org.npci.upiapp", // BHIM UPI
];

const UPI_SCHEMES = ["tez", "gpay", "phonepe", "paytmmp", "upi"];

function applyUpiQueriesToManifest(androidManifest) {
  const manifest = androidManifest.manifest ?? (androidManifest.manifest = {});
  const queriesList = Array.isArray(manifest.queries) ? manifest.queries : (manifest.queries = [{}]);
  if (queriesList.length === 0) {
    queriesList.push({});
  }
  const queries = queriesList[0];

  const existingPackages = Array.isArray(queries.package) ? queries.package : (queries.package = []);
  const packageNames = new Set(
    existingPackages.map((item) => item?.$?.["android:name"]).filter(Boolean),
  );
  for (const pkgName of UPI_PACKAGES) {
    if (!packageNames.has(pkgName)) {
      existingPackages.push({ $: { "android:name": pkgName } });
      packageNames.add(pkgName);
    }
  }

  const existingIntents = Array.isArray(queries.intent) ? queries.intent : (queries.intent = []);
  const hasSchemeIntent = (scheme) =>
    existingIntents.some((intent) => {
      const actions = Array.isArray(intent?.action) ? intent.action : [];
      const dataList = Array.isArray(intent?.data) ? intent.data : [];
      const isViewAction = actions.some(
        (a) => a?.$?.["android:name"] === "android.intent.action.VIEW",
      );
      const hasScheme = dataList.some((d) => d?.$?.["android:scheme"] === scheme);
      return isViewAction && hasScheme;
    });

  for (const scheme of UPI_SCHEMES) {
    if (!hasSchemeIntent(scheme)) {
      existingIntents.push({
        action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
        data: [{ $: { "android:scheme": scheme } }],
      });
    }
  }

  return androidManifest;
}

function withUpiQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyUpiQueriesToManifest(cfg.modResults);
    return cfg;
  });
}

module.exports = withUpiQueries;
module.exports.UPI_PACKAGES = UPI_PACKAGES;
module.exports.UPI_SCHEMES = UPI_SCHEMES;
module.exports.applyUpiQueriesToManifest = applyUpiQueriesToManifest;
