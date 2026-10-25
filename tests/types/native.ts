import {Modal, Toast, AjaxForm, ScrollObserver} from 'mzui';
import {Modal as ModalModule, type ModalOptions} from 'mzui/modal';
import {Toast as ToastModule, type ToastHandle, type ToastType} from 'mzui/toast';
import {AjaxForm as AjaxFormModule, type AjaxFormOptions, type AjaxFormResult, type AjaxFormSubmitDetail, type AjaxFormCompleteDetail} from 'mzui/ajax-form';
import {ScrollObserver as ScrollModule, type ScrollState} from 'mzui/scroll-observer';

const dialog = document.createElement('dialog');
const modalOptions: ModalOptions = {label: 'Details', initialFocus: '[autofocus]'};
const modal: Modal = new ModalModule(dialog, modalOptions);
const opened: boolean = modal.show();
modal.hide('saved');
modal.destroy();

const toast: Toast = new ToastModule(document.body, {duration: 2000, closeLabel: '关闭'});
const toastType: ToastType = 'success';
const notice: ToastHandle = toast.show('Saved', {type: toastType});
notice.dismiss();
toast.clear();
toast.destroy();

interface Saved {id: number;}
const options: AjaxFormOptions = {method: 'POST', timeout: 10000, fetch: globalThis.fetch};
const ajax: AjaxForm<Saved> = new AjaxFormModule<Saved>(document.createElement('form'), options);
const response: Promise<AjaxFormResult<Saved> | null> = ajax.submit();
ajax.element.addEventListener('mzui:submit', event => {
    const detail = (event as CustomEvent<AjaxFormSubmitDetail>).detail;
    detail.formData.set('extra', 'value');
});
ajax.element.addEventListener('mzui:complete', event => {
    const detail = (event as CustomEvent<AjaxFormCompleteDetail<Saved>>).detail;
    console.info(detail.result?.response.status, detail.error);
});
response.then(result => {
    if (result && result.data && typeof result.data !== 'string') {
        const id: number = result.data.id;
        console.info(id, result.response.status);
    }
});
ajax.abort();
ajax.destroy();

const scroll: ScrollObserver = new ScrollModule(window, {onChange(state) {
    const direction: 'up' | 'down' | 'none' = state.direction;
    console.info(direction, state.atEnd);
}});
const current: ScrollState = scroll.refresh();
scroll.destroy();

// @ts-expect-error Modal requires a native dialog element.
new Modal(document.createElement('div'));
// @ts-expect-error duration is a number of milliseconds.
new Toast(document.body, {duration: 'fast'});
// @ts-expect-error method is a supported HTTP method.
new AjaxForm(document.createElement('form'), {method: 'INVALID'});
// @ts-expect-error raw HTML rendering is not part of the text-only Toast API.
toast.show('Message', {html: true});
// @ts-expect-error native form submission returns data, not the jQuery chaining API.
ajax.submit().ajaxform('destroy');
void [opened, current];
