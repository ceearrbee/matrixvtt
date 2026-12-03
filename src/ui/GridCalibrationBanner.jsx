import { h } from 'preact';
import { gridCalibrationSignal } from '../state/ui-signals.js';
import { activeMapIdSignal } from '../state/signals.js';
import { calibrationPlan } from '../map/grid-calibration.js';
import { applyGridCalibration, cancelGridCalibration } from '../map/actions/grid-calibration.js';

// What the box would do, so Apply is never a surprise.
function describe(plan) {
  if (!plan.ok) return plan.message;
  const { grid_offset_x: left, grid_offset_y: top } = plan.patch;
  return `Grid will be ${plan.width} by ${plan.height} squares of ${plan.cellPx} px, starting ${left} px from the left and ${top} px from the top. Drag again to change it.`;
}

function readout(box, map) {
  if (!box) return { text: 'Drag a box over one grid square on the map.', ok: false };
  const plan = map ? calibrationPlan(map, box) : { ok: false, message: 'This map is no longer here.' };
  return { text: describe(plan), ok: plan.ok };
}

export function GridCalibrationBanner({ ui }) {
  const calibration = gridCalibrationSignal.value;
  if (!calibration || calibration.mapId !== activeMapIdSignal.value) return null;

  const { text, ok } = readout(calibration.box, ui.state.maps.get(calibration.mapId));
  return h('div', { class: 'map-hint map-mode-banner', 'data-grid-calibration': '' }, [
    h('span', { class: 'map-mode-banner__text', role: 'status' }, text),
    h('button', {
      type: 'button', class: 'dbt dbt--sm btn-primary',
      disabled: !ok,
      onClick: () => applyGridCalibration(ui),
    }, 'Apply'),
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => cancelGridCalibration(ui) }, 'Cancel'),
  ]);
}
