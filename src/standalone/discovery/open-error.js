import { describeNetworkError } from '../../utils/errorHandling.js';

/** Show a failed open in the discovery error area. */
export function reportOpenError(app, err) {
  app.appLog.add('error', `✗ open failed: ${err?.message}`);
  app.setError('discovery-error', `Could not open the campaign: ${describeNetworkError(err)}`);
}
