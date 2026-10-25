import $ = require('jquery');
import installLegacy, {install} from '../../types/jquery';
import type {MZUI} from '../../types/jquery';

const registered: JQueryStatic = install($);
installLegacy(registered);

const trigger = $('#open');
trigger.display({display: 'modal', target: '#dialog', keyboard: true, ariaLabel: '编辑资料'}).addClass('ready');
trigger.display('show', {content: 'Loading…'});
trigger.display('hide');
trigger.display('toggle', [false, {animate: false}]);
trigger.display('destroy');
const modal = new $.Display(trigger, {display: 'modal', target: '#dialog'});
modal.show({remote: '/fragment', remoteError(xhr, status) { return `Failed: ${status} (${xhr.status})`; }});
modal.hide(() => trigger.trigger('focus'));
modal.destroy();
const owned = new $.Display({content: 'Content', target: '!new', duration: 0});
owned.show();
const shown: boolean = owned.isShow();
$.Display.dismiss();
$.messager.success('Saved', {autoHide: 2500});
$.messager.warning('Network unavailable', {contentType: 'text', closeLabel: 'Dismiss'});
$.Display.plugs('notice', options => ({...options, target: '!new', contentType: 'text'}), false);

const form = $('form') as JQuery<HTMLFormElement>;
form.ajaxform({
    timeout: 15000,
    messageHtml: false,
    messages: {timeout: '请求超时，请重试。'},
    onSubmit(data) {
        data.intent = 'save';
        data.tag = ['one', 'two'];
        return data;
    },
    onResponse(response) { return response; },
    onSuccess(response) { if (response.result === 'success') this.addClass('saved'); },
    onError(error, type, xhr) { console.warn(type, xhr.status, error); return false; },
    onComplete({status}) { this.attr('data-status', status); }
});
form.ajaxform('abort').ajaxform('destroy');
const formInstance = $.ajaxForm(form);
formInstance?.destroy();
const formData: FormData = $.convertObjectToFormData({tag: ['one', 'two'], file: new File(['hello'], 'hello.txt')});
const values = $.convertFormDataToObject(formData);

$(window).listenScroll({container: 'body', listenScroll(active, direction, top) {
    const preciseDirection: 'up' | 'down' = direction;
    console.info(active, preciseDirection, top, this.isInScroll);
}}).listenScroll('refresh').listenScroll('destroy');
const scroll = new $.fn.listenScroll.Constructor($(window), {minDelta: 5});
scroll.destroy();

const color: MZUI.Color = new $.Color({h: 210, s: 0.8, l: 0.4});
const hex: string = color.lighten(5).hexStr();
const hue: number = color.hue();
color.hue(hue + 20).rgb({r: 30});
$.Skin.set('brand', hex);
$('.badge').skin({skin: 'brand', paint(style) { return style.color !== ''; }}).skin('paint', '#abcdef');
const skin = new $.Skin($('.badge'), {outline: true});
skin.paint();
$.formatDate(new Date(), 'yyyy-MM-dd');
$.format('Hello {0}', 'MZUI');

// @ts-expect-error duration must be numeric.
trigger.display({duration: 'fast'});
// @ts-expect-error messageHtml requires an explicit boolean.
form.ajaxform({messageHtml: 'yes'});
// @ts-expect-error only documented lifecycle methods are available.
form.ajaxform('remove');
// @ts-expect-error message keys are checked.
form.ajaxform({messages: {unknown: 'oops'}});
// @ts-expect-error destroy is not implemented by the legacy Skin plugin.
$('.badge').skin('destroy');
void [shown, values];
