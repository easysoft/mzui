/* ========================================================================
 * MZUI: ajaxform.js
 * https://github.com/easysoft/mzui
 * ========================================================================
 * Copyright (c) 2016-2020 cnezsoft.com; Licensed MIT
 * ======================================================================== */


!(function ($, window, undefined) {
    'use strict';

    var NAME = 'mzui.ajaxform';
    var EVENT_NAMESPACE = '.mzuiAjaxForm';
    var nextErrorId = 0;
    var defaultMessages = {
        timeout: 'Request timed out. Please try again.',
        error: 'Request failed. Please try again.',
        parsererror: 'Invalid server response. Please try again.'
    };

    var convertFormDataToObject = function(formData) {
        var object = Object.create(null);
        formData.forEach(function(value, key) {
            if (!Object.prototype.hasOwnProperty.call(object, key)) object[key] = value;
            else if (Array.isArray(object[key])) object[key].push(value);
            else object[key] = [object[key], value];
        });
        return object;
    };

    var convertObjectToFormData = function(object) {
        if (object instanceof window.FormData) return object;
        var formData = new window.FormData();
        Object.keys(object).forEach(function(key) {
            var values = Array.isArray(object[key]) ? object[key] : [object[key]];
            values.forEach(function(value) { formData.append(key, value); });
        });
        return formData;
    };

    var setAjaxForm = function ($form, options) {
        if (!$form.length) return;
        var existing = $form.data(NAME);
        if (existing) {
            $.extend(existing.options, options);
            return existing;
        }
        options = $.extend({timeout: 30000, messageHtml: false}, options);
        var state = {options: options, pending: null, redirectTimer: null, destroyed: false, errors: []};
        $form.data(NAME, state);

        var callEvent = function (name, data) {
            var event = $.Event(name);
            if (!Array.isArray(data)) data = [data];
            $form.trigger(event, data);
            if (typeof options[name] === 'function') return options[name].apply($form, data);
            return event.result;
        };

        var getMessage = function(name) {
            return options.messages && options.messages[name] !== undefined ? options.messages[name] : defaultMessages[name];
        };

        var clearErrors = function(group) {
            state.errors = state.errors.filter(function(entry) {
                if (group && entry.element !== group) return true;
                entry.fields.forEach(function(field) {
                    var $field = $(field.element);
                    if (field.describedBy == null) $field.removeAttr('aria-describedby');
                    else $field.attr('aria-describedby', field.describedBy);
                    if (field.invalid == null) $field.removeAttr('aria-invalid');
                    else $field.attr('aria-invalid', field.invalid);
                });
                entry.messages.forEach(function(element) { $(element).remove(); });
                $(entry.element).toggleClass('has-error', entry.hadError);
                return false;
            });
        };

        var renderMessage = function($target, message) {
            $target.empty();
            if (Array.isArray(message)) {
                var $list = $('<ul/>').appendTo($target);
                message.forEach(function(item) { renderMessage($('<li/>').appendTo($list), item); });
            } else {
                $target[options.messageHtml ? 'html' : 'text'](message == null ? '' : String(message));
            }
        };

        var notify = function(type, message) {
            $.messager[type](message, {contentType: options.messageHtml ? 'html' : 'text'});
        };

        var showMessage = function (message) {
            var $message = $form.find('.form-message');
            if ($message.length) {
                var $content = $message.find('.content');
                renderMessage($content.length ? $content : $message, message);
                $message.attr('role', 'alert').removeClass('hide hidden').show();
            } else notify('warning', message);
        };

        var finish = function(request, xhr, status) {
            if (request.finished) return;
            request.finished = true;
            if (state.pending === request) state.pending = null;
            if (request.buttons) {
                request.buttons.forEach(function(button) {
                    $(button.element).prop('disabled', button.disabled)
                        .toggleClass('disabled', button.disabledClass).toggleClass('loading', button.loadingClass);
                });
                if (request.busy == null) $form.removeAttr('aria-busy');
                else $form.attr('aria-busy', request.busy);
            }
            if (request.started) callEvent('onComplete', {xhr: xhr, status: status});
        };

        state.abort = function() {
            var request = state.pending;
            if (!request) return;
            request.cancelled = true;
            try {
                if (request.xhr) request.xhr.abort();
            } finally {
                finish(request, request.xhr, 'abort');
            }
        };
        state.destroy = function() {
            if (state.destroyed) return;
            state.destroyed = true;
            window.clearTimeout(state.redirectTimer);
            $form.off(EVENT_NAMESPACE).removeData(NAME);
            clearErrors();
            state.abort();
        };

        var handleResponse = function(response) {
            clearErrors();
            if (response.result === 'success') {
                var locate = options.locate || response.locate;
                var locateHandler;
                if (locate) {
                    if ((locate === 'parent' || locate === 'top') && window[locate]) {
                        locateHandler = function() { window[locate].location.reload(); };
                    } else if (locate === 'self' || locate === 'reload') {
                        locateHandler = function() { window.location.reload(); };
                    } else {
                        var destination = new window.URL(locate, window.location.href);
                        if (destination.protocol !== 'http:' && destination.protocol !== 'https:') throw new Error('Unsupported redirect URL.');
                        locateHandler = function() { window.location.href = destination.href; };
                    }
                }
                if (response.message) {
                    notify('success', response.message);
                    if (locateHandler) state.redirectTimer = window.setTimeout(locateHandler, 1200);
                } else if (locateHandler) locateHandler();
                return;
            }
            var message = response.message || response.reason || response.error;
            if (!message) return;
            if ($.isPlainObject(message)) {
                $.each(message, function (msgId, msg) {
                    var $fields = $form.find('input, select, textarea').filter(function() {
                        return this.id === msgId || this.name === msgId;
                    });
                    var $group = $fields.closest('.control,.form-group');
                    if (!$group.length) return showMessage(msg);
                    $group.each(function() {
                        var group = this, $item = $(group);
                        var entry = state.errors.filter(function(error) { return error.element === group; })[0];
                        if (!entry) {
                            entry = {element: group, hadError: $item.hasClass('has-error'), fields: [], messages: []};
                            state.errors.push(entry);
                        }
                        var errorId;
                        do { errorId = 'mzui-form-error-' + (++nextErrorId); }
                        while (window.document.getElementById(errorId));
                        var $msg = $('<div class="help-text control-message"/>').attr('id', errorId).appendTo($item);
                        entry.messages.push($msg[0]);
                        renderMessage($msg, msg);
                        $fields.each(function() {
                            if ($(this).closest('.control,.form-group')[0] !== group) return;
                            var element = this, $field = $(element);
                            if (!entry.fields.some(function(field) { return field.element === element; })) {
                                entry.fields.push({element: element, describedBy: $field.attr('aria-describedby'), invalid: $field.attr('aria-invalid')});
                            }
                            var describedBy = $field.attr('aria-describedby');
                            $field.attr('aria-describedby', describedBy ? describedBy + ' ' + errorId : errorId).attr('aria-invalid', 'true');
                        });
                        $item.addClass('has-error');
                    });
                });
            } else showMessage(message);
        };

        $form.on('submit' + EVENT_NAMESPACE, function (e) {
            e.preventDefault();
            if (state.destroyed || state.pending) return;
            window.clearTimeout(state.redirectTimer);
            var form = $form[0], request = {};
            state.pending = request;
            try {
                var submitter = (e.originalEvent || e).submitter;
                var formData = new window.FormData(form);
                if (submitter && submitter.form === form && submitter.name && !submitter.disabled) {
                    formData.append(submitter.name, submitter.value);
                }
                var data = convertFormDataToObject(formData);
                var userSubmitData = callEvent('onSubmit', [data]);
                if (userSubmitData === false || state.destroyed || request.cancelled) {
                    finish(request, null, 'cancelled');
                    return;
                }
                if (userSubmitData !== undefined) data = userSubmitData;
                if (typeof options.dataConverter === 'function') data = options.dataConverter(data);
                formData = convertObjectToFormData(data);
                var method = String(options.type || (submitter && submitter.getAttribute('formmethod')) || form.getAttribute('method') || 'GET').toUpperCase();
                var body = formData;
                if (method === 'GET' || method === 'HEAD') {
                    var query = new window.URLSearchParams();
                    formData.forEach(function(value, key) {
                        query.append(key, value instanceof window.File ? value.name : value);
                    });
                    body = query.toString();
                }
                request.buttons = Array.prototype.filter.call(form.elements, function(element) {
                    return element.type === 'submit' || element.type === 'image';
                }).map(function(element) {
                    var $button = $(element);
                    var snapshot = {element: element, disabled: element.disabled, disabledClass: $button.hasClass('disabled'), loadingClass: $button.hasClass('loading')};
                    $button.prop('disabled', true).addClass('disabled loading');
                    return snapshot;
                });
                request.busy = $form.attr('aria-busy');
                $form.attr('aria-busy', 'true');
                request.started = true;
                request.xhr = $.ajax({
                    url: options.url || (submitter && submitter.getAttribute('formaction')) || form.getAttribute('action') || window.location.href,
                    type: method,
                    processData: false,
                    async: true,
                    timeout: options.timeout,
                    contentType: false,
                    dataType: options.dataType || $form.data('type') || 'json',
                    data: body,
                    success: function (response, status, xhr) {
                        if (request.cancelled || state.destroyed || state.pending !== request) return;
                        try {
                            var userResponse = callEvent('onResponse', [response, status]);
                            if (userResponse === false) return;
                            if (userResponse !== undefined) response = userResponse;
                            try {
                                if (typeof response === 'string') response = JSON.parse(response);
                                if (!response || typeof response !== 'object') throw new Error('Invalid JSON response.');
                            } catch (parseError) {
                                if (callEvent('onError', [parseError, 'parsererror', xhr]) !== false) showMessage(getMessage('parsererror'));
                                return;
                            }
                            if (callEvent('onSuccess', response) !== false) handleResponse(response);
                            callEvent('onResult', response);
                        } catch (error) {
                            finish(request, xhr, 'callbackerror');
                            throw error;
                        }
                    },
                    error: function (xhr, errorType, error) {
                        if (request.finished || state.destroyed || state.pending !== request) return;
                        try {
                            if (callEvent('onError', [error, errorType, xhr]) !== false && errorType !== 'abort') {
                                showMessage(getMessage(errorType === 'timeout' || errorType === 'parsererror' ? errorType : 'error'));
                            }
                        } catch (callbackError) {
                            finish(request, xhr, 'callbackerror');
                            throw callbackError;
                        }
                    },
                    complete: function (xhr, status) { finish(request, xhr, status); }
                });
            } catch (error) {
                finish(request, request.xhr, 'error');
                throw error;
            }
        }).on('change' + EVENT_NAMESPACE, function (e) {
            $form.find('.form-message').hide();
            var group = $(e.target).closest('.control,.form-group')[0];
            if (group) clearErrors(group);
        });

        try { callEvent('init'); }
        catch (error) { state.destroy(); throw error; }
        return state;
    };

    $.ajaxForm = setAjaxForm;
    $.convertObjectToFormData = convertObjectToFormData;
    $.convertFormDataToObject = convertFormDataToObject;

    $.fn.ajaxform = function (options) {
        return this.each(function () {
            var $form = $(this), state = $form.data(NAME);
            if (typeof options === 'string') {
                if (options !== 'abort' && options !== 'destroy') throw new Error('Unknown ajaxform method: ' + options);
                if (state) state[options]();
            } else {
                var dataOptions = $.extend({}, $form.data(), options);
                delete dataOptions[NAME];
                setAjaxForm($form, dataOptions);
            }
        });
    };

    $(function () { $('.ajaxform').ajaxform(); });

}(CoreLib, window, undefined));
