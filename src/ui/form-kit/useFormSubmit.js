/**
 * The one submit path for kit forms: validate, show field errors, save,
 * close. A thrown save shows an error notice and keeps the form open;
 * `save` returning false keeps it open without a notice.
 */
import { useState } from 'preact/hooks';
import { FormReader, applyFieldErrors } from '../../utils/forms.js';
import { VTTError, ErrorType, showErrorNotification, describeError } from '../../utils/errorHandling.js';

export function useFormSubmit({ formRef, fields, schema, save, onClose, action }) {
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const form = formRef.current;
    const { values, errors } = new FormReader(form).validate(fields, schema);
    applyFieldErrors(form, errors, fields);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      if ((await save(values)) === false) return;
      onClose();
    } catch (err) {
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, describeError(`Could not ${action}`, err), err));
    } finally {
      setBusy(false);
    }
  };

  return { onSubmit, busy };
}
