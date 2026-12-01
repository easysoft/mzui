/* ========================================================================
 * MZUI: scroll-listener.js
 * https://github.com/easysoft/mzui
 * ========================================================================
 * Copyright (c) 2016 cnezsoft.com; Licensed MIT
 * ======================================================================== */


!(function($){
    'use strict';

    var NAME = 'mzui.scrollListener';

    var ScrollListener = function($element, options) {
        var that           = this;
        that.options       = options = $.extend({}, ScrollListener.DEFAULT, $element.data(), options);
        that.$             = $element;
        that.$container    = options.container ? (options.container == 'parent' ? that.$.parent() : $(options.container)) : that.$;
        that.lastScrollTop = 0;
        that.lastCallTime  = 0;
        that.destroyed = false;
        that.schedule = function() {
            if(that.destroyed || that.scrollTimer || that.scrollFrame) return;
            var delay = Math.max(0, options.handleInterval - (Date.now() - that.lastCallTime));
            that.scrollTimer = window.setTimeout(function() {
                that.scrollTimer = null;
                that.scrollFrame = window.requestAnimationFrame(function() {
                    that.scrollFrame = null;
                    that.refresh(true);
                });
            }, delay);
        };
        $element[0].addEventListener('scroll', that.schedule, {passive: true});
        window.addEventListener('resize', that.schedule);
        var content = that.content = $element[0] === window ? document.body : $element[0];
        content.addEventListener('load', that.schedule, true);
        if(window.ResizeObserver) {
            that.resizeObserver = new window.ResizeObserver(that.schedule);
            that.resizeObserver.observe(content);
            if(content.firstElementChild) that.resizeObserver.observe(content.firstElementChild);
        }
        if(window.MutationObserver) {
            that.mutationObserver = new window.MutationObserver(that.schedule);
            that.mutationObserver.observe(content, {subtree: true, childList: true, characterData: true});
        }
        try { that.refresh(); }
        catch(error) { that.destroy(); throw error; }
    };

    ScrollListener.prototype.onScroll = function(skipUnchanged) {
        var that = this;
        if(that.destroyed) return;
        var options = that.options;
        var isWindow = that.$[0] === window;
        var root = isWindow ? (document.scrollingElement || document.documentElement) : that.$[0];
        var scrollTop = Math.max(0, isWindow ? window.pageYOffset : root.scrollTop);
        var viewportHeight = isWindow ? window.innerHeight : root.clientHeight;
        var scrollHeight = root.scrollHeight;
        var canScroll = scrollHeight > viewportHeight + 1;
        var delta = scrollTop - that.lastScrollTop;
        var direction = that.scrollDirection || 'down';
        if(Math.abs(delta) >= options.minDelta || scrollTop === 0) {
            if(delta) direction = delta > 0 ? 'down' : 'up';
            that.lastScrollTop = scrollTop;
        }
        that.$container.toggleClass(options.inScrollClass, scrollTop > 0)
            .toggleClass(options.directionClass + '-down', direction === 'down')
            .toggleClass(options.directionClass + '-up', direction === 'up')
            .toggleClass(options.directionClass + '-over', scrollTop + viewportHeight >= scrollHeight - 1);
        if(options.canScrollClass) that.$container.toggleClass(options.canScrollClass, canScroll);
        that.isInScroll = scrollTop > 0;
        that.scrollDirection = direction;
        that.lastCallTime = Date.now();
        var previous = that.scrollState;
        that.scrollState = {scrollTop: scrollTop, viewportHeight: viewportHeight, scrollHeight: scrollHeight, direction: direction};
        // Automatic observation must not loop when a listener writes text inside the root.
        // Direct onScroll()/refresh() calls retain their explicit notification behavior.
        if(skipUnchanged === true && previous && previous.scrollTop === scrollTop && previous.viewportHeight === viewportHeight && previous.scrollHeight === scrollHeight && previous.direction === direction) return;
        that.$container.callEvent(that, 'listenScroll', [that.isInScroll, direction, scrollTop]);
    };

    ScrollListener.prototype.refresh = ScrollListener.prototype.onScroll;

    ScrollListener.prototype.destroy = function() {
        if(this.destroyed) return;
        this.destroyed = true;
        window.clearTimeout(this.scrollTimer);
        window.cancelAnimationFrame(this.scrollFrame);
        this.$[0].removeEventListener('scroll', this.schedule);
        window.removeEventListener('resize', this.schedule);
        this.content.removeEventListener('load', this.schedule, true);
        if(this.resizeObserver) this.resizeObserver.disconnect();
        if(this.mutationObserver) this.mutationObserver.disconnect();
        if(this.$.data(NAME) === this) this.$.removeData(NAME);
    };

    ScrollListener.NAME = NAME;
    ScrollListener.DEFAULT = {
        minDelta      : 20,
        handleInterval: 100,
        inScrollClass : 'in-scroll',
        directionClass: 'scroll',
        canScrollClass: 'can-scroll'
    };

    $.bindFn('listenScroll', ScrollListener);

    $(function() {
        $(window).listenScroll({container: 'body'});
        $('.listen-scroll').listenScroll();
    });
}(CoreLib));
