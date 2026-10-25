import 'jquery';

/** Explicitly register the legacy plugins on a jQuery instance. */
export function install(jquery: JQueryStatic): JQueryStatic;
export default install;

export namespace MZUI {
    type ElementTarget = string | Element | Document | Window | JQuery;
    type DisplayContent = string | number | boolean | Element | JQuery | null;
    type DisplayValue<T> = T | ((this: Display, options: DisplayOptions) => T);
    type DisplayLifecycle = (this: Display, options: DisplayOptions) => boolean | void;

    interface DisplayOptions {
        name?: string;
        display?: string;
        element?: ElementTarget | null;
        target?: DisplayValue<ElementTarget>;
        container?: ElementTarget;
        selector?: string;
        trigger?: string | false | null;
        triggerMethod?: 'show' | 'hide' | 'toggle';
        displayAuto?: boolean;
        preventDefault?: boolean;
        stopPropagation?: boolean;
        targetClass?: string;
        targetZIndex?: number | 'none';
        targetDismiss?: boolean | string;
        backdrop?: boolean | string;
        backdropDismiss?: boolean;
        keyboard?: boolean;
        ariaLabel?: string;
        title?: string;
        content?: DisplayValue<DisplayContent>;
        contentType?: 'text' | 'html';
        source?: DisplayValue<ElementTarget | null>;
        template?: string | ((content: unknown, options: DisplayOptions) => DisplayContent);
        remote?: DisplayValue<string | JQuery.AjaxSettings<unknown> | false>;
        remoteType?: string;
        remoteError?: DisplayContent | ((this: Display, xhr: JQuery.jqXHR<unknown>, status: string, error: unknown) => DisplayContent | void);
        remoteStatus?: 'loading' | 'success' | 'error' | 'abort';
        loadingClass?: string;
        showInClass?: string;
        showSingle?: boolean | string;
        activeClass?: string;
        activeSingle?: boolean;
        animate?: boolean | string | number;
        duration?: number;
        autoHide?: boolean | number;
        placement?: DisplayValue<string | Record<string, string | number> | false>;
        arrow?: boolean | string;
        scrollTop?: boolean | number;
        plugSkin?: boolean;
        plugDisplay?: boolean;
        checkShow?: DisplayValue<boolean>;
        icon?: string;
        type?: string;
        closeButton?: boolean;
        closeLabel?: string;
        $target?: JQuery;
        show?: DisplayLifecycle;
        shown?: DisplayLifecycle;
        hide?: DisplayLifecycle;
        hidden?: DisplayLifecycle;
        loaded?: DisplayLifecycle;
        displayed?: DisplayLifecycle;
    }

    interface Display {
        readonly options: DisplayOptions;
        readonly $: JQuery | null;
        readonly destroyed?: boolean;
        readonly last?: DisplayOptions | false | null;
        show(options?: DisplayOptions, callback?: () => void): void;
        show(callback: () => void): void;
        hide(options?: DisplayOptions, callback?: () => void): void;
        hide(callback: () => void): void;
        toggle(options?: DisplayOptions, callback?: () => void): void;
        /** The historical boolean argument means "currently shown": true hides. */
        toggle(currentlyShown: boolean, options?: DisplayOptions): void;
        toggle(currentlyShown: boolean, callback: () => void): void;
        isShow(options?: DisplayOptions): boolean;
        destroy(): void;
        update(target: JQuery, options: DisplayOptions, callback?: (remote: unknown) => void, readyCallback?: () => void): void;
    }

    type DisplayPlug = (this: Display, options: DisplayOptions) => DisplayOptions;
    interface DisplayConstructor {
        new(options?: DisplayOptions): Display;
        new(element: JQuery, options?: DisplayOptions): Display;
        readonly NAME: string;
        readonly DEFAULT: DisplayOptions;
        readonly all: Record<string, Display>;
        readonly last?: string;
        dismiss(name?: string, callback?: () => void): void;
        dismiss(callback: () => void): void;
        plugs(name: string): DisplayPlug | undefined;
        plugs(name: string, plug: DisplayPlug, pluginName?: string | false): void;
        plugs(plugins: Record<string, DisplayPlug>): void;
    }

    interface DisplayPlugin<TElement> {
        (options?: DisplayOptions): JQuery<TElement>;
        (method: 'show' | 'hide', options?: DisplayOptions | (() => void) | [DisplayOptions, () => void]): JQuery<TElement>;
        (method: 'toggle', options?: DisplayOptions | boolean | [DisplayOptions, () => void] | [boolean, DisplayOptions]): JQuery<TElement>;
        (method: 'isShow', options?: DisplayOptions): JQuery<TElement>;
        (method: 'destroy'): JQuery<TElement>;
        readonly Constructor: DisplayConstructor;
        noConflict(): DisplayPlugin<TElement>;
    }

    interface Messager extends Omit<Display, 'show'> {
        show(content: string, options?: DisplayOptions): void;
        primary(content: string, options?: DisplayOptions): void;
        success(content: string, options?: DisplayOptions): void;
        info(content: string, options?: DisplayOptions): void;
        warning(content: string, options?: DisplayOptions): void;
        danger(content: string, options?: DisplayOptions): void;
        important(content: string, options?: DisplayOptions): void;
        special(content: string, options?: DisplayOptions): void;
    }

    type FormValue = string | number | boolean | Blob | null;
    type FormValues = Record<string, FormValue | FormValue[]>;
    type FormMessage = string | string[] | Record<string, string | string[]>;
    interface AjaxFormResponse {
        result?: string;
        message?: FormMessage;
        reason?: FormMessage;
        error?: FormMessage;
        locate?: string;
        [key: string]: unknown;
    }
    interface AjaxFormCompletion {
        xhr: JQuery.jqXHR<unknown> | null | undefined;
        status: string;
    }
    interface AjaxFormOptions {
        url?: string;
        type?: string;
        dataType?: string;
        /** Milliseconds; defaults to 30000. Set 0 to disable the timeout. */
        timeout?: number;
        locate?: string;
        /** Allow trusted HTML messages. Never pass untrusted HTML. Defaults to false. */
        messageHtml?: boolean;
        messages?: Partial<Record<'timeout' | 'error' | 'parsererror', string>>;
        dataConverter?: (data: FormValues | FormData) => FormValues | FormData;
        init?: (this: JQuery<HTMLFormElement>) => void;
        onSubmit?: (this: JQuery<HTMLFormElement>, data: FormValues) => FormValues | FormData | false | void;
        onResponse?: (this: JQuery<HTMLFormElement>, response: unknown, status: string) => unknown;
        onSuccess?: (this: JQuery<HTMLFormElement>, response: AjaxFormResponse) => boolean | void;
        onResult?: (this: JQuery<HTMLFormElement>, response: AjaxFormResponse) => void;
        onError?: (this: JQuery<HTMLFormElement>, error: unknown, errorType: string, xhr: JQuery.jqXHR<unknown>) => boolean | void;
        onComplete?: (this: JQuery<HTMLFormElement>, completion: AjaxFormCompletion) => void;
    }
    interface AjaxForm {
        readonly options: AjaxFormOptions;
        readonly destroyed: boolean;
        abort(): void;
        destroy(): void;
    }

    interface ScrollOptions {
        container?: ElementTarget | 'parent';
        minDelta?: number;
        handleInterval?: number;
        inScrollClass?: string;
        directionClass?: string;
        canScrollClass?: string | false;
        listenScroll?: (this: ScrollListener, inScroll: boolean, direction: 'up' | 'down', scrollTop: number) => void;
    }
    interface ScrollListener {
        readonly options: ScrollOptions;
        readonly $: JQuery;
        readonly isInScroll: boolean;
        readonly scrollDirection: 'up' | 'down';
        refresh(): void;
        onScroll(): void;
        destroy(): void;
    }
    interface ScrollConstructor {
        new(element: JQuery<Element | Document | Window>, options?: ScrollOptions): ScrollListener;
        readonly NAME: string;
        readonly DEFAULT: ScrollOptions;
    }
    interface ScrollPlugin<TElement> {
        (options?: ScrollOptions): JQuery<TElement>;
        (method: 'refresh' | 'onScroll' | 'destroy'): JQuery<TElement>;
        readonly Constructor: ScrollConstructor;
        noConflict(): ScrollPlugin<TElement>;
    }

    interface RGB { r: number; g: number; b: number; a: number; }
    interface HSL { h: number; s: number; l: number; a: number; }
    type ColorInput = string | number | ({r: number} & Partial<RGB>) | ({h: number} & Partial<HSL>);
    interface Color extends RGB {
        rgb(): RGB;
        rgb(value: number | Partial<RGB>): this;
        hue(): number;
        hue(value: number): this;
        darken(amount: number): this;
        lighten(amount: number): this;
        fade(amount: number): this;
        saturate(amount: number): this;
        clone(): Color;
        toHsl(): HSL;
        luma(): number;
        contrast(dark?: ColorInput, light?: ColorInput, threshold?: number): Color;
        hexStr(): string;
        toCssStr(): string;
    }
    interface ColorConstructor {
        new(color?: ColorInput): Color;
        new(red: number, green: number, blue: number, alpha?: number): Color;
        isColor(value: unknown): boolean;
    }

    interface SkinOptions {
        skin?: string | number;
        pale?: boolean;
        outline?: boolean;
        tint?: boolean;
        dark?: boolean;
        hueSpace?: number;
        saturation?: number;
        lightness?: number;
        threshold?: number;
        darkLight?: number;
        paleLight?: number;
        paint?: (this: Skin, style: {backgroundColor: string; borderColor: string; color: string}) => boolean | void;
    }
    interface Skin {
        readonly options: SkinOptions;
        readonly color: Color;
        paint(skin?: string | number): void;
    }
    interface SkinConstructor {
        new(element: JQuery, options?: SkinOptions): Skin;
        readonly NAME: string;
        readonly DEFAULT: SkinOptions;
        readonly all: Record<string, string | number>;
        set(name: string, skin: string | number): void;
        set(skins: Record<string, string | number>): void;
    }
    interface SkinPlugin<TElement> {
        (options?: SkinOptions): JQuery<TElement>;
        (method: 'paint', skin?: string | number): JQuery<TElement>;
        readonly Constructor: SkinConstructor;
        noConflict(): SkinPlugin<TElement>;
    }
}

declare global {
    interface JQuery<TElement = HTMLElement> {
        display: MZUI.DisplayPlugin<TElement>;
        modal: MZUI.DisplayPlugin<TElement>;
        dropdown: MZUI.DisplayPlugin<TElement>;
        popover: MZUI.DisplayPlugin<TElement>;
        collapse: MZUI.DisplayPlugin<TElement>;
        displaySelf: MZUI.DisplayPlugin<TElement>;
        messager: MZUI.DisplayPlugin<TElement>;
        ajaxform(options?: MZUI.AjaxFormOptions): this;
        ajaxform(method: 'abort' | 'destroy'): this;
        listenScroll: MZUI.ScrollPlugin<TElement>;
        skin: MZUI.SkinPlugin<TElement>;
    }

    interface JQueryStatic {
        Display: MZUI.DisplayConstructor;
        messager: MZUI.Messager;
        Skin: MZUI.SkinConstructor;
        Color: MZUI.ColorConstructor;
        readonly TapName: 'click';
        ajaxForm(form: JQuery<HTMLFormElement>, options?: MZUI.AjaxFormOptions): MZUI.AjaxForm | undefined;
        convertFormDataToObject(data: FormData): Record<string, FormDataEntryValue | FormDataEntryValue[]>;
        convertObjectToFormData(data: MZUI.FormValues | FormData): FormData;
        formatDate(date: Date | string | number, format: string): string;
        format(template: string, values: Record<string, unknown>): string;
        format(template: string, ...values: unknown[]): string;
        format(date: Date, format: string): string;
        isStr(value: unknown): value is string;
        isNum(value: unknown): value is number;
        is$(value: unknown): value is JQuery;
    }
}
