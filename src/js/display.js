/* ========================================================================
 * MZUI: display.js
 * https://github.com/easysoft/mzui
 * ========================================================================
 * Copyright (c) 2016 cnezsoft.com; Licensed MIT
 * ======================================================================== */

!(function($, undefined, window, document){
    'use strict';

    var uuid                = 1200,
        TAP_EVENT_NAME      = $.TapName,
        STR_DISPLAY         = 'display',
        STR_ORIGINAL_CLASS  = 'orginalClass',
        STR_HIDDEN          = 'hidden',
        STR_LOADING         = 'loading',
        STR_BODY            = 'body',
        TARGET_EVENT_SUFFIX = '.' + STR_DISPLAY + '.oneTarget',
        NAME                = 'mzui.' + STR_DISPLAY,
        inverseSide         = {left: 'right', bottom: 'top', top: 'bottom', right: 'left'},
        modalStack          = [],
        modalIsolation      = [],
        loadingDisplays     = {};

    function updateLoadingState() {
        $(STR_BODY).toggleClass('has-display-loading', Object.keys(loadingDisplays).length > 0);
    }

    function restoreAttribute(element, name, value) {
        if(value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
    }

    function isolateModal() {
        modalIsolation.forEach(function(saved) {
            restoreAttribute(saved.element, 'inert', saved.inert);
            restoreAttribute(saved.element, 'aria-hidden', saved.hidden);
        });
        modalIsolation = [];
        var top = modalStack[modalStack.length - 1];
        if(!top || !top.last) return;
        var element = top.last.$target[0];
        while(element && element.parentElement) {
            var parent = element.parentElement;
            Array.prototype.forEach.call(parent.children, function(sibling) {
                if(sibling === element || /^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName) || (sibling.classList.contains('display-backdrop') && sibling.getAttribute('data-display-name') === top.last.name)) return;
                modalIsolation.push({element: sibling, inert: sibling.getAttribute('inert'), hidden: sibling.getAttribute('aria-hidden')});
                sibling.setAttribute('inert', '');
                sibling.setAttribute('aria-hidden', 'true');
            });
            if(parent === document.body) break;
            element = parent;
        }
    }

    function focusableElements($target) {
        return $target.find('button, input, select, textarea, a[href], summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable="true"]').filter(function() {
            if($(this).is(':disabled') || this.type === 'hidden' || (this.tabIndex < 0 && this.getAttribute('contenteditable') !== 'true') || $(this).closest('[hidden], [inert], [aria-hidden="true"], .hidden').length) return false;
            var element = this;
            while(element && element !== $target[0]) {
                var style = window.getComputedStyle(element);
                if(style.display === 'none' || style.visibility === 'hidden') return false;
                element = element.parentElement;
            }
            return true;
        });
    }

    // Display constructor([$element], options)
    // $element is optional
    var Display = function($element, options) {
        var that = this;
        if($.isPlainObject($element)) {
            options  = $element;
            $element = null;
        }
        options = $.extend({element: $element}, Display.DEFAULT, $element ? $element.data() : null, options);

        var display = options.display;
        if(display && Display.plugs['_' + display]) {
            options = $.calValue(Display.plugs['_' + display], that, options);
        }

        var selector = options.selector;

        if(!$element)     options.trigger = null;
        if(!options.name) options.name    = STR_DISPLAY + uuid++;

        var triggerCallback = function(e) {
            if(options.stopPropagation && e && e.stopPropagation) e.stopPropagation();
            var $this = $(this);
            var thisOptions = $this.data() || {};
            thisOptions.element = this;

            if($this.is('a')) {
                var href = $this.data('url') || $this.attr('href');
                if(href && href !== '#' && href.indexOf('##') < 0) {
                    if(!options.target && /^#[a-z]/i.test(href)) {
                        thisOptions.target = href;
                    } else if(!thisOptions.remote) {
                        thisOptions.remote = href;
                    }
                }
                if(e && e.preventDefault && options.preventDefault !== false) e.preventDefault();
            }
            that[options.triggerMethod](thisOptions);
        };

        that.eventNamespace = '.mzuiDisplay' + uuid++;
        if(options.trigger) {
            var triggerEvents = options.trigger.split(/\s+/).map(function(event) {return event + that.eventNamespace;}).join(' ');
            selector ? $element.on(triggerEvents, selector, triggerCallback) : $element.on(triggerEvents, triggerCallback);
        }

        that.$       = $element;
        that.options = options;

        if(options.displayAuto !== undefined && options.displayAuto !== false) {
            if(selector && $element) {
                $element.find(selector).each(triggerCallback);
            } else that.show();
        } else if(selector && $element) {
            var activeClass = options.activeClass;
            $element.find(selector).filter('[data-display-auto]' + (activeClass ? (',.' + activeClass) : '')).each(triggerCallback);
        }
    };

    Display.prototype._getTarget = function(options) {
        var that = this;

        var target = $.calValue(options.target, that, options);
        if(target === '!new' || target === '#' + STR_DISPLAY + 'Target') {
            var targetId = STR_DISPLAY + 'Target-' + options.name,
                layerId = STR_DISPLAY + 'Layer-' + options.name;
            $('#' + targetId).remove();
            target = $('<div class="' + STR_DISPLAY + ' ' + STR_HIDDEN + '"/>').attr({id: targetId});
            var $layer = $('#' + layerId);
            if(!$layer.length) $layer = $('<div class="' + STR_DISPLAY + '-layer"/>').attr({id: layerId}).appendTo(STR_BODY);
            options.layer = options.container = $layer.append(target);
        } else if(target === '!self') {
            target = options.element || that.$;
        }

        target = $(target).addClass(STR_DISPLAY).attr('data-' + STR_DISPLAY + '-name', options.name);
        if(!target.parent().length) {
            target.appendTo(options.container);
        }
        if(!target.data(STR_ORIGINAL_CLASS)) target.data(STR_ORIGINAL_CLASS, target.attr('class'));
        return target;
    };

    Display.prototype.update = function($target, options, callback, readyCallback) {
        var that = this;
        var fillContent = function(content) {
            var template = options.template;
            if(typeof template === 'function') {
                content = template(content, options);
            } else if($.isStr(template)) {
                content = $.format(template, content);
            }

            if(content !== false) {
                if($.is$(content)) {
                    $target.empty().append(content);
                } else {
                    $target[options.contentType === 'text' ? 'text' : 'html'](content);
                }
            }
        };

        that._cancelRemote();
        var remote = $.calValue(options.remote, that, options);
        if(remote) {
            var remoteCall = that.remoteCall,
                loadingClass = options.loadingClass,
                ajaxOptions = $.isStr(remote) ? {url: remote} : remote;
            var isCurrent = function() {return !that.destroyed && that.remoteCall === remoteCall;};
            var finishLoading = function() {
                if(!isCurrent()) return;
                that.xhr = null;
                that._clearLoading();
                if(options.remoteStatus !== 'abort') $target.addClass(options.showInClass);
            };
            that.loadingOptions = options;
            options.remoteStatus = 'loading';
            loadingDisplays[that.eventNamespace] = true;
            $target.removeClass(options.showInClass + ' load-error').addClass(loadingClass).attr('aria-busy', 'true');
            updateLoadingState();
            if(options.$backdrop) options.$backdrop.addClass(loadingClass);

            var request = $.ajax($.extend({dataType: options.remoteType || 'html'}, ajaxOptions, {
                success: function(data, status, xhr) {
                    if(!isCurrent()) return;
                    options.remoteStatus = 'success';
                    try {
                        fillContent(data);
                        ajaxOptions.success && ajaxOptions.success(data, status, xhr);
                    } finally {
                        // A consumer callback can throw before jQuery calls complete.
                        finishLoading();
                    }
                },
                error: function(xhr, status, error) {
                    if(!isCurrent()) return;
                    options.remoteStatus = status === 'abort' ? 'abort' : 'error';
                    try {
                        if(status === 'abort') return;
                        var fallback = typeof options.remoteError === 'function' ? options.remoteError.call(that, xhr, status, error) : options.remoteError;
                        if(fallback === undefined) $target.text('加载失败，请重试。');
                        else if(fallback !== false) fillContent(fallback);
                        $target.addClass('load-error');
                        $.callEvent('loadError', options.loadError, that, that.$, [xhr, status, error]);
                        ajaxOptions.error && ajaxOptions.error(xhr, status, error);
                    } finally {
                        finishLoading();
                    }
                },
                complete: function(xhr, status) {
                    if(!isCurrent()) return;
                    finishLoading();
                    if(options.remoteStatus === 'success') {
                        if(that.lastRemote !== remote) {
                            $(options.container).scrollTop(0);
                            that.lastRemote = remote;
                        }
                        $.callEvent('loaded', options.loaded, that, that.$, options);
                        $(document).triggerHandler(STR_DISPLAY + '.loaded', [that, that.$, options]);
                        readyCallback && readyCallback();
                    }
                    ajaxOptions.complete && ajaxOptions.complete(xhr, status);
                }
            }));
            if(isCurrent() && options.remoteStatus === 'loading') that.xhr = request;
        } else {
            var content = $.calValue(options.content, that, options),
                source = options.source;
            if(source) {
                source = $($.calValue(source, that, options));
                source = source.parent().length ? source.clone() : source;
                content = content ? source.html(content) : source;
            }
            fillContent(content);
            readyCallback && readyCallback();
        }
        callback && callback(remote);
    };

    Display.prototype._clearLoading = function() {
        var options = this.loadingOptions;
        if(options) {
            options.$target.removeClass(options.loadingClass).removeAttr('aria-busy');
            if(options.$backdrop) options.$backdrop.removeClass(options.loadingClass);
        }
        this.loadingOptions = null;
        delete loadingDisplays[this.eventNamespace];
        updateLoadingState();
    };

    Display.prototype._cancelRemote = function() {
        // Invalidate before abort: jQuery invokes abort callbacks synchronously.
        this.remoteCall = (this.remoteCall || 0) + 1;
        var xhr = this.xhr;
        this.xhr = null;
        this._clearLoading();
        if(xhr) xhr.abort();
    };

    Display.prototype._clearTimers = function() {
        var that = this;
        ['animateCall', 'shownCall', 'autoHideCall', 'backdropCall'].forEach(function(name) {
            clearTimeout(that[name]);
            that[name] = null;
        });
    };

    Display.prototype._focusModal = function() {
        var options = this.last;
        if(!options || modalStack[modalStack.length - 1] !== this) return;
        var $focusable = focusableElements(options.$target);
        var element = $focusable.filter('[autofocus]')[0] || $focusable[0] || options.$target[0];
        if(element) element.focus();
    };

    Display.prototype._activateKeyboard = function(options) {
        var that = this, $target = options.$target;
        var isModal = options.display === 'modal' || $target.hasClass('modal');
        if(isModal && modalStack.indexOf(that) < 0) {
            that.returnFocus = that.returnFocus || (document.activeElement === document.body ? $(options.element)[0] : document.activeElement);
            var saved = {};
            ['role', 'aria-modal', 'aria-label', 'aria-labelledby', 'tabindex'].forEach(function(name) {saved[name] = $target[0].getAttribute(name);});
            that.modalAttributes = saved;
            $target.attr({'role': $target.attr('role') || 'dialog', 'aria-modal': 'true', 'tabindex': $target.attr('tabindex') || '-1'});
            if(!$target.attr('aria-labelledby') && !$target.attr('aria-label')) {
                var $title = $target.find('.heading .title, h1, h2, h3').first();
                if(options.ariaLabel) $target.attr('aria-label', options.ariaLabel);
                else if($title.length) {
                    if(!$title.attr('id')) $title.attr('id', options.name + '-title');
                    $target.attr('aria-labelledby', $title.attr('id'));
                } else $target.attr('aria-label', options.title || '对话框');
            }
            modalStack.push(that);
            isolateModal();
            that._focusModal();
        }
        $(document).off(that.eventNamespace).on('keydown' + that.eventNamespace, function(event) {
            var top = modalStack[modalStack.length - 1];
            if(event.isDefaultPrevented() || that.last !== options || (top ? top !== that : Display.last !== options.name)) return;
            if((event.key === 'Escape' || event.keyCode === 27) && options.keyboard) {
                event.preventDefault();
                that.hide();
            } else if(isModal && (event.key === 'Tab' || event.keyCode === 9)) {
                var $focusable = focusableElements($target), first = $focusable[0], last = $focusable[$focusable.length - 1];
                var active = document.activeElement;
                if(!first || !$target[0].contains(active) || active === $target[0] || (event.shiftKey ? active === first : active === last)) {
                    event.preventDefault();
                    ((event.shiftKey ? last : first) || $target[0]).focus();
                }
            }
        });
        if(isModal) $(document).on('focusin' + that.eventNamespace, function(event) {
            if(modalStack[modalStack.length - 1] === that && that.last === options && !$target[0].contains(event.target)) that._focusModal();
        });
    };

    Display.prototype._deactivateKeyboard = function(options) {
        $(document).off(this.eventNamespace);
        var index = modalStack.indexOf(this);
        if(index >= 0) {
            modalStack.splice(index, 1);
            isolateModal();
            var saved = this.modalAttributes;
            if(saved) Object.keys(saved).forEach(function(name) {restoreAttribute(options.$target[0], name, saved[name]);});
            this.modalAttributes = null;
        }
    };

    Display.prototype._getOptions = function(extraOptions) {
        var that = this;
        var options   = $.extend({}, that.options, extraOptions);

        var display = options.display;
        if(display && Display.plugs[display]) {
            options = $.calValue(Display.plugs[display], that, options);
        }

        if(!options.$target) options.$target = that._getTarget(options);

        return options;
    };

    Display.prototype.show = function(extraOptions, callback) {
        if(typeof extraOptions === 'function') {
            callback = extraOptions;
            extraOptions = null;
        }

        var that = this;
        if(that.destroyed) return;
        that._clearTimers();
        that._cancelRemote();
        if(that.finishHide) that.finishHide();
        if(that.last) {
            that._deactivateKeyboard(that.last);
            that.last.$target.off(TARGET_EVENT_SUFFIX + that.eventNamespace).removeClass(that.last.showInClass).addClass(STR_HIDDEN);
            $('#backdrop-' + that.last.name).remove();
            $(STR_BODY).removeClass('display-show-' + that.last.name);
            if(that.last.layer) that.last.layer.remove();
            delete Display.all[that.last.name];
        }
        var options = that._getOptions(extraOptions);
        that.last = options;

        var $target        = options.$target,
            activeClass    = options.activeClass,
            animate        = options.animate,
            element        = options.element,
            placement      = options.placement,
            $layer         = options.layer,
            suggestAnimate = '',
            suggestArrow   = '',
            displayName    = options.name,
            arrow          = options.arrow,
            backdrop       = options.backdrop,
            $element       = $(element);

        $target.attr('class', 'invisible ' + $target.data(STR_ORIGINAL_CLASS) + ' ' + (options.targetClass || '')).removeClass(STR_HIDDEN);

        if($.callEvent('show', options.show, that, that.$, options) === false) {
            $target.attr('class', $target.data(STR_ORIGINAL_CLASS));
            that.last = false;
            delete Display.all[options.name];
            if(options.layer) options.layer.remove();
            return callback && callback();
        }

        if(that.last !== options) return;
        Display.last = displayName;
        Display.all[displayName] = that;

        if(options.showSingle) {
            (options.showSingle === true ? $target.parent().children() : $(options.showSingle)).not($target).removeClass(options.showInClass).addClass(STR_HIDDEN);
        }

        if($layer) $layer.removeClass(STR_HIDDEN);

        if(backdrop) {
            var backdropId = 'backdrop-' + displayName;
            $('#' + backdropId).remove();
            var $backdrop = options.$backdrop = $('<div class="display-backdrop"/>').attr({
                id: backdropId,
                type: options.display,
                'data-display-name': displayName
            }).appendTo(STR_BODY).css('zIndex', uuid++);
            if(backdrop === true) backdrop = 'fade';
            if($.isStr(backdrop)) $backdrop.addClass(backdrop);
            $(STR_BODY).addClass('display-show-' + options.name);
            that.backdropCall = setTimeout(function(){$backdrop.addClass('in');}, 10);

            if(options.backdropDismiss) {
                $backdrop.attr('data-dismiss', STR_DISPLAY);
            }
        }

        if(options.targetZIndex !== 'none') ($layer || $target).css('zIndex', options.targetZIndex || uuid++);

        if(activeClass && element) {
            if(options.activeSingle) $element.parent().children().removeClass(activeClass);
            $element.addClass(activeClass);
        }

        that.update($target, options, function(isRemoteContent) {
            if(options.scrollTop) $(options.container).scrollTop(0);
            placement = $.calValue(placement, that, options);
            if(placement) {
                if($.isStr(placement) && placement[0] == '{') {
                    placement = JSON.parse(placement);
                }
                var $body = $('body');
                if($.isPlainObject(placement)) {
                    $target.css(placement);
                } else if(placement === 'overlay') {
                    var bounding = $element[0].getBoundingClientRect();
                    $target.css({position: 'absolute', left: bounding.left, top: bounding.top, width: bounding.width, height: bounding.height});
                } else if(placement.indexOf('beside') === 0) {
                    $target.css({position: 'fixed'});
                    placement = placement.split('-');
                    var $win = $(window);
                    var beside = placement[1] || 'auto',
                        floatSide = placement[2] || 'center',
                        bounding = $element[0].getBoundingClientRect(),
                        width = $target.width(),
                        height = $target.height(),
                        wWidth = $win.width(),
                        wHeight = $win.height(),
                        floatStart = floatSide === 'start',
                        floatEnd = floatSide === 'end',
                        top, left;
                    var eTop = bounding.top,
                        eLeft = bounding.left,
                        eWidth = bounding.width,
                        eHeight = bounding.height;

                    if(beside === 'auto') {
                        if(eTop + eHeight + height <= wHeight) {
                            beside = 'bottom';
                        } else if(height <= eTop) {
                            beside = 'top';
                        } else if(eLeft + eWidth + width <= wWidth) {
                            beside = 'right';
                        } else if(width <= eLeft) {
                            beside = 'left';
                        } else beside = 'bottom'
                    }

                    var bestLeft = floatStart ? eLeft : (floatEnd ? (eLeft + eWidth) : (eLeft + eWidth/2 - width/2)),
                        bestTop = floatStart ? eTop : (floatEnd ? (eTop + eHeight) : (eTop + eHeight/2 - height/2));

                    if(beside === 'bottom') {
                        top = eTop + eHeight;
                        left = bestLeft;
                    } else if(beside === 'top') {
                        top = eTop - height;
                        left = bestLeft;
                    } else if(beside === 'right') {
                        top = bestTop;
                        left = eLeft + eWidth;
                    } else {
                        top = bestTop;
                        left = eLeft - width;
                    }

                    $target.css({
                        top: Math.max(0, Math.min(top, wHeight - height)),
                        left: Math.max(0, Math.min(left, wWidth - width))
                    });

                    suggestArrow = inverseSide[beside];
                    suggestAnimate = 'fade scale-from-' + suggestArrow;
                } else {
                    placement = placement.split('-');
                    var justify = placement[0],
                        align = placement[1],
                        layerCss = {};
                    if(justify == 'top' || justify == 'bottom' || justify == 'left' || justify == 'right') {
                        layerCss.justifyContent = 'flex-' + ((justify === 'top' || justify == 'left') ? 'start' : 'end');
                        layerCss.flexDirection = (justify == 'top' || justify == 'bottom') ? 'column' : 'row';
                        layerCss.alignItems = align ? (align == 'center' ? 'center' : (align == 'left' ? 'flex-start' : 'flex-end')) : 'stretch';
                    }

                    if($layer) $layer.css(layerCss);
                    suggestAnimate = justify;
                    suggestArrow = inverseSide[suggestAnimate];
                    suggestAnimate = 'from-' + suggestAnimate;
                }
            }

            if(arrow) {
                var arrowClass = 'display-arrow arrow-' + suggestArrow;
                if($.isStr(arrow)) arrowClass += ' ' + arrow;
                $target.addClass(arrowClass);
            }

            var afterShow = function() {
                if(that.destroyed || that.last !== options) return;
                $target.removeClass('invisible');
                if(!isRemoteContent) $target.addClass(options.showInClass);

                that._activateKeyboard(options);
                callback && callback();
                if(that.last !== options) return;

                var autoHide = options.autoHide;
                if(autoHide) {
                    that.autoHideCall = setTimeout(function(){if(that.last === options) that.hide();}, $.isNum(autoHide) ? autoHide : 5000);
                }

                that.shownCall = setTimeout(function() {
                    if(that.destroyed || that.last !== options) return;
                    // Visibility/inert changes may postpone focus in a real browser.
                    if(!$target[0].contains(document.activeElement)) that._focusModal();
                    $.callEvent('shown', options.shown, that, that.$, options);
                    $(document).triggerHandler(STR_DISPLAY + '.shown', [that, that.$, options]);
                }, options.duration + 50);

                if(options.targetDismiss) {
                    $target.one((options.targetDismiss === true ? TAP_EVENT_NAME : options.targetDismiss) + TARGET_EVENT_SUFFIX + that.eventNamespace, function(){that.hide();});
                }
            };

            if(animate) {
                if(animate === true) {
                    $target.addClass(suggestAnimate ? ('enter-' + suggestAnimate) : 'fade');
                } else {
                    if($.isStr(animate)) {
                        $target.addClass(animate.replace('suggest', suggestAnimate));
                    } else if($.isNum(animate)) {
                        options.duration = animate;
                    }
                }

                clearTimeout(that.animateCall);
                that.animateCall = setTimeout(afterShow, 10);
            } else {
                afterShow();
            }
        }, function() {
            if(that.destroyed || that.last !== options) return;
            if(document.activeElement === $target[0]) that._focusModal();
            $.callEvent('displayed', options.displayed, that, that.$, options);
            $(document).triggerHandler(STR_DISPLAY + '.displayed', [that, that.$, options]);

            if(options.plugSkin && $.fn.skin) {
                $target.find('[data-skin]').skin();
            }

            if(options.plugDisplay) {
                $target.find('[data-' + STR_DISPLAY + ']').display();
            }

            if($.fn.listenScroll) {
                $target.find('.listen-scroll').listenScroll();
            }
        });

    };

    Display.prototype.hide = function(extraOptions, callback) {
        if(typeof extraOptions === 'function') {
            callback = extraOptions;
            extraOptions = null;
        }
        var that = this, options = that.last;
        if(!options && !that.destroyed) {
            var initial = $.extend({}, that.options, extraOptions);
            var target = $.calValue(initial.target, that, initial);
            if(target && target !== '!new' && target !== '#displayTarget') options = that._getOptions(initial);
        }
        if(!options) return callback && callback();
        if($.callEvent('hide', options.hide, that, that.$, options) === false) return callback && callback();
        that._clearTimers();
        that._cancelRemote();
        that._deactivateKeyboard(options);
        that.last = false;
        var $target = options.$target.off(TARGET_EVENT_SUFFIX + that.eventNamespace),
            $backdrop = $('#backdrop-' + options.name),
            returnFocus = that.returnFocus;
        that.returnFocus = null;
        var afterHide = that.finishHide = function() {
            that.finishHide = null;
            $target.addClass(STR_HIDDEN);
            $backdrop.remove();
            $(STR_BODY).removeClass(STR_DISPLAY + '-show-' + options.name);
            if(options.layer) options.layer.remove();
            delete Display.all[options.name];
            if(Display.last === options.name) Display.last = Object.keys(Display.all).pop();
            if(returnFocus && document.documentElement.contains(returnFocus) && !$(returnFocus).closest('[inert]').length) returnFocus.focus();
            $.callEvent(STR_HIDDEN, options[STR_HIDDEN], that, that.$, options);
            $(document).triggerHandler(STR_DISPLAY + '.' + STR_HIDDEN, [that, that.$, options]);
            callback && callback();
        };
        if(options.activeClass && options.element) $(options.element).removeClass(options.activeClass);
        $target.removeClass(options.showInClass);
        $backdrop.removeClass('in');
        if(options.animate) that.animateCall = setTimeout(afterHide, options.duration + 50);
        else afterHide();
    };

    Display.prototype.destroy = function() {
        if(this.destroyed) return;
        var options = this.last;
        this.destroyed = true;
        this._clearTimers();
        this._cancelRemote();
        if(this.finishHide) this.finishHide();
        if(options) {
            this._deactivateKeyboard(options);
            options.$target.off(TARGET_EVENT_SUFFIX + this.eventNamespace).removeClass(options.showInClass).addClass(STR_HIDDEN);
            $('#backdrop-' + options.name).remove();
            $(STR_BODY).removeClass(STR_DISPLAY + '-show-' + options.name);
            if(options.activeClass && options.element) $(options.element).removeClass(options.activeClass);
            if(options.layer) options.layer.remove();
            if(this.returnFocus && document.documentElement.contains(this.returnFocus)) this.returnFocus.focus();
        }
        if(this.$) this.$.off(this.eventNamespace).removeData(NAME);
        delete Display.all[this.options.name];
        if(options) delete Display.all[options.name];
        if(Display.last === this.options.name || (options && Display.last === options.name)) Display.last = Object.keys(Display.all).pop();
        this.last = this.$ = this.returnFocus = null;
    };

    Display.prototype.isShow = function(options) {
        if(this.destroyed) return false;
        options = $.extend({}, this.options, this.last || {}, options);
        if(options.checkShow) return $.calValue(options.checkShow, this, options);
        var target = $.calValue(options.target, this, options);
        if(target === '!self') target = options.element || this.$;
        var $target = options.$target || (target && target !== '!new' && target !== '#displayTarget' ? $(target) : null);
        return !!($target && $target.hasClass(options.showInClass));
    };

    Display.prototype.toggle = function(options, callback) {
        var toggle;
        if(options === true || options === false) {
            toggle = options;
            options = $.isPlainObject(callback) ? callback : null;
            if(options) callback = null;
        } else {
            toggle = this.isShow(options);
        }
        this[toggle ? 'hide' : 'show'](options, callback);
    };

    Display.NAME = NAME;
    Display.DEFAULT = {
        // display: '',    // the display type

        trigger: TAP_EVENT_NAME,        // trigger event name
        // name: '',              // unique name
        triggerMethod: 'show', // trigger method: show, toggle, hide

        // target: null,   // page, tooltip,
        // selector: null, // trigger event selector,
        // targetClass: null // CSS class be add to the target element
        // targetGroup: '',
        container: STR_BODY,
        // arrow: false,   // Display arrow beside target edge
        // scrollTop: false,
        plugSkin: true,
        plugDisplay: true,
        // targetDismiss: false,

        content: false,          // content source
        // remote: '',              // remote source
        // remoteType: 'html',      // html or json
        // remoteError: '',         // content or function for remote error
        // contentType: 'html',     // Content type: html or text
        // source: '',              // function or jquery selector
        // template: null,          // string to format content,
        loadingClass: STR_LOADING, // CSS class to append to target and body element

        showInClass: 'in',     // CSS class to be add after show target
        // showSingle: false,     //
        animate: true,         // boolean, CSS classes or number for duration
        duration: 300,         // animation duration
        // backdrop: false,    // show backdrop or not,
        // placement: false,   // target placement, 'screen-center', 'screen-top-left'...
        keyboard: true,        // if true then hide target on press ESC
        backdropDismiss: true, // if true then dismiss display on tab backdrop
        // autoHide: 0,           // if set a number then auto hide the target after the given millionseconds

        // activeClass: '',    // active class add to the trigger element after target show and remove it after the target hide
        activeSingle: true, // make sure active class only be add to a single trigger element

        // events callback
        // show: null,     // callback before show target
        // shown: null,    // callback after show target
        // hide: null,     // callback before hide target
        // hidden: null,   // callback after hide target
        // loaded: null,   // callback after load target
    };

    Display.plugs = function(name, func, fnName) {
        if($.isPlainObject(name)) {
            $.each(name, Display.plugs);
        } else if(func) {
            Display.plugs[name] = func;
            name = name.indexOf('_') === 0 ? name.substr(1) : name;
            if(!$.fn[name] && fnName !== false) {
                $.bindFn(fnName || name, Display, {display: name});
            }
        } else {
            return Display.plugs[name];
        }
    };

    Display.all = {};

    Display.dismiss = function(name, callback) {
        if(typeof name === 'function') {
            callback = name;
            name = '';
        }
        name = name || Display.last;
        var display = Display.all[name];
        if(display) display.hide(callback);
    };

    $.bindFn(STR_DISPLAY, Display);
    $.Display = Display;

    $(function() {
        $('[data-' + STR_DISPLAY + ']').display();

        $('body').on(TAP_EVENT_NAME, '[data-dismiss="' + STR_DISPLAY + '"]', function() {
            var $this = $(this), dataName = 'data-' + STR_DISPLAY + '-name',
                name = $this.attr(dataName);
            if(!name || name == 'null' || name == 'undefined') name = $this.closest('.' + STR_DISPLAY).attr(dataName);
            Display.dismiss(name);
        });
    });
}(CoreLib, undefined, window, document));
