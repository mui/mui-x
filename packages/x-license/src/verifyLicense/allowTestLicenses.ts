// Hazard: this ships as is. Setting it to `true` or reading it from the environment lets users of
// published packages activate test license keys. Test setups swap the module in `vitest.shared.mts`.
export const ALLOW_TEST_LICENSES: boolean = false;
