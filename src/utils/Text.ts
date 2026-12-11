import { MimeTypes } from '@/utils/Constants';


/**
 * Copies text to the clipboard.
 *
 * Tries the async Clipboard API first. If it's missing (non-HTTPS page) or
 * rejects (iframe without `allow="clipboard-write"`, document not focused),
 * then it falls back to the legacy `execCommand('copy')` route.
 *
 * Call it directly from a user gesture such as a click handler. Safari refuses
 * the copy if anything is awaited before this call.
 *
 * @param text - The plain text to put on the clipboard.
 * @returns A promise that resolves to `true` if the text was copied and
 *   `false` if both methods failed. It never rejects.
 *
 * @example
 * button.addEventListener('click', async () => {
 *   const copied = await copyText(referenceId);
 *   showToast(copied ? 'Copied!' : "Couldn't copy");
 * });
 */
export async function copyToClipboard(text: string) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);

            return true;
        } catch {
            // Blocked by an iframe policy, missing focus or permissions: try the legacy path.
        }
    }

    /**
     * Fallback to copying text with the deprecated `document.execCommand('copy')`.
     *
     * It listens for the `copy` event that `execCommand()` fires and replaces the event's data.
     * This leaves the page's focus, leaves selection and scroll position alone, and doesn't open the virtual
     * keyboard on mobile.
     *
     * Returns `true` only if the browser ran the command and the handler wrote
     * the text. `execCommand()` can return `true` even when `clipboardData` is
     * null, and in that case the browser would copy the user's current
     * selection.
     */
    let copied = false;

    function onCopy(event: ClipboardEvent) {
        if (!event.clipboardData) {
            return;
        }

        event.clipboardData.setData('text/plain', text);
        event.preventDefault();
        copied = true;
    }

    document.addEventListener('copy', onCopy);

    try {
        return document.execCommand('copy') && copied;
    } catch {
        return false;
    } finally {
        document.removeEventListener('copy', onCopy);
    }
}


interface Base64EncodeOptions {
    mimeType?: string;
    urlEncode?: boolean;
    nullOnFail?: boolean;
}

interface Base64DecodeOptions {
    urlDecode?: boolean;
    nullOnFail?: boolean;
}

/**
 * Encodes a string with Base64.
 *
 * Optionally, creates a data URL if a `mimeType` is specified.
 *
 * @param str - String to Base64-encode.
 * @param [options]
 * @param [options.mimeType] - Mime type of the content; include this if you want a [Data URL]{@link https://developer.mozilla.org/en-US/docs/Web/HTTP/Basics_of_HTTP/Data_URIs}.
 * @param [options.urlEncode] - If the string should be Base64-URL-encoded instead of just Base64-encoded (e.g. for crypto).
 * @param [options.nullOnFail] - If null should be returned instead of the original string upon failure.
 * @returns Base64-encoded string (or original string/null on failure).
 *
 * @see [Why `urlEncode` needs to be specified]{@link https://developer.mozilla.org/en-US/docs/Glossary/Base64#the_unicode_problem}
 * @see [Base64 vs Base64-URL]{@link https://stackoverflow.com/questions/28100601/decode-url-safe-base64-in-javascript-browser-side}
 * @see [Verifying JWT which uses Base64-URL-encoded strings]{@link https://stackoverflow.com/questions/56357330/how-to-verify-an-es256-jwt-token-using-web-crypto-when-public-key-is-distributed}
 */
export function base64Encode(str: string, options: Base64EncodeOptions & { nullOnFail: true }): string | null;
export function base64Encode(str: string, options?: Base64EncodeOptions & { nullOnFail?: false }): string;
export function base64Encode(str: string, options?: Base64EncodeOptions): string | null;
export function base64Encode(str: string, {
    mimeType = '',
    urlEncode = false,
    nullOnFail = false,
}: Base64EncodeOptions = {}) {
    try {
        const base64String = urlEncode
            ? btoa(unescape(encodeURIComponent(str)))
            : btoa(str);

        if (mimeType) {
            return `data:${mimeType};base64,${base64String}`;
        }

        return base64String;
    } catch (couldNotEncodeError) {}

    return nullOnFail ? null : str;
}


/**
 * Decodes a Base64-encoded string.
 *
 * @param str - String to Base64-decode.
 * @param options
 * @param [options.urlDecode] - If the string was Base64-URL-encoded instead of just Base64-encoded (e.g. for crypto).
 * @param [options.nullOnFail] - If null should be returned instead of the original string upon failure.
 * @returns Base64-decoded string (or original string/null on failure).
 */
export function base64Decode(str: string, options: Base64DecodeOptions & { nullOnFail: true }): string | null;
export function base64Decode(str: string, options?: Base64DecodeOptions & { nullOnFail?: false }): string;
export function base64Decode(str: string, options?: Base64DecodeOptions): string | null;
export function base64Decode(str: string, {
    urlDecode = false,
    nullOnFail = false,
}: Base64DecodeOptions = {}) {
    try {
        return urlDecode
            ? decodeURIComponent(escape(atob(str)))
            : atob(str);
    } catch (couldNotDecodeLikelyMalformedError) {}

    return nullOnFail ? null : str;
}


/**
 * Encodes a string with Base64-URL encoding.
 */
export function base64UrlEncode(str: string) {
    return btoa(str)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+/g, '');
}

/**
 * Decodes a Base64-URL-encoded string.
 */
export function base64UrlDecode(str: string) {
    let strWithValidChars = str
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    switch (strWithValidChars.length % 4 ) {
        case 0:
            break;
        case 2:
            strWithValidChars += '==';
            break;
        case 3:
            strWithValidChars += '=';
            break;
        default:
            break;
    }

    try {
        strWithValidChars = decodeURIComponent(atob(strWithValidChars).replace(/(.)/g, (fullStringMatch, matchGroup) => {
            let code = matchGroup.charCodeAt(0).toString(16);

            if (code.length < 2) {
                code = '0' + code;
            }

            return '%' + code;
        }));
    } catch (decodeURIComponentError) {
        try {
            strWithValidChars = atob(strWithValidChars);
        } catch (atobError) {}
    }

    return strWithValidChars;
}


/**
 * Extracts the content string from a Base64 data URL.
 * Optionally, decode the content string for direct usage.
 *
 * e.g. Either `'aGVsbG8gd29ybGQ='` (`decode == false`) or
 * `'hello world'` (`decode == true`) would be extracted
 * from `'data:text/plain;base64,aGVsbG8gd29ybGQ='`.
 *
 * @param dataUrl - Base64 data URL, including the `data`/`base64` header content.
 * @param [decode=false] - Decode the Base64 content string.
 * @returns The Base64 content from the data URL.
 */
export function getTextFromBase64DataUrl(dataUrl = '', decode = false) {
    const encodedContentString = dataUrl.replace(/(.*?base64,)/, '');

    if (!decode) {
        return encodedContentString;
    }

    return base64Decode(encodedContentString);
}


/**
 * Extracts the mime type from a Base64 data URL.
 *
 * e.g. `image/svg+xml` would be extracted
 * from `data:image/svg+xml;base64,aGVsbG8gd29ybGQ=`.
 *
 * @param dataUrl - Base64 data URL, including the `data`/`base64` header content.
 * @returns The mime type from the data URL.
 */
export function getMimeTypeFromDataUrl(dataUrl = '') {
    try {
        return dataUrl.match(/(?<=data:)[^;]+/)?.[0] ?? null;
    } catch (e) {
        // Could not find match, likely a malformed data URL
    }

    return null;
}


/**
 * Converts a Blob's data to Base64.
 *
 * @param blob - Blob whose data to convert.
 * @returns Base64 string of the data.
 */
export async function blobToBase64(blob: Blob): Promise<FileReader['result']> {
    // FileReader uses callbacks, so we must use the basic Promise API
    return await new Promise((res, rej) => {
        const reader = new FileReader();

        reader.onload = () => {
            res(reader.result);
        };
        reader.onerror = e => {
            rej(e);
        };

        reader.readAsDataURL(blob);
    });
}


/**
 * Converts an HTML `<img>` element's data to a Base64 string.
 *
 * @example <caption>Convert an SVG to a PNG</caption>
 * const img = document.querySelector('img[src*="svg"]');
 * downloadDataAsFile(imageToBase64(img), {
 *     fileName: 'my-file.png',
 * });
 *
 * @param img - Image whose data to convert.
 * @param [options]
 * @param [options.mimeType] - Desired MIME type of the resulting Base64 string.
 * @param [options.compressionQuality] - Compression quality for lossy image algorithms (e.g. JPEG or WEBP).
 * @returns Base64 string of the image.
 *
 * @see [StackOverflow post on common methods for conversion]{@link https://stackoverflow.com/questions/6150289/how-can-i-convert-an-image-into-base64-string-using-javascript/20285053#20285053}
 * @see [MDN docs on `canvas.toDataURL()`]{@link https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toDataURL}
 */
export function imageToBase64(img: HTMLImageElement, {
    mimeType = MimeTypes.PNG,
    compressionQuality = 1,
} = {}) {
    // Since the element was never appended to the document, it doesn't require cleanup (garbage collection will handle it)
    // See: https://stackoverflow.com/questions/1847220/javascript-document-createelement-delete-domelement/1847289#1847289
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    canvas.width = img.width;
    canvas.height = img.height;

    ctx?.drawImage(img, 0, 0);

    return canvas.toDataURL(mimeType, compressionQuality);
}


/**
 * Gets a {@code Document} from the passed {@code dataUrl}.
 *
 * Data URLs formatting: `data:MIME_TYPE;base64,BASE_64_STRING`.
 *
 * e.g. `data:image/svg+xml;base64,aGVsbG8gd29ybGQ=`
 *
 * @param dataUrl - Data URL to parse into XML.
 * @returns Respective Document object generated from the retrieved XML.
 */
export function getXmlDocFromDataUrl(dataUrl: string) {
    const mimeType = getMimeTypeFromDataUrl(dataUrl);
    const xmlText = getTextFromBase64DataUrl(dataUrl, true);
    const xmlParser = new DOMParser();

    // Data URLs can hold any MIME type; `DOMParser` throws for those it doesn't support.
    return xmlParser.parseFromString(xmlText, (mimeType || MimeTypes.XML) as DOMParserSupportedType);
}


/**
 * Stringifies an {@link XMLDocument} since {@code .toString()} just returns {@code [object XMLDocument]}.
 *
 * @param xmlDoc - XML Document to stringify.
 * @param [options]
 * @param [options.removeHtmlAndBodyTags] - Remove {@code <html><body>[content]</body></html>} tags automatically injected by JS API.
 * @returns Stringified XML document.
 */
export function xmlToString(xmlDoc: Document, {
    removeHtmlAndBodyTags = true,
} = {}) {
    let xmlString = new XMLSerializer().serializeToString(xmlDoc)
        .replace(/xmlns=""( )?/g, '')  /* Remove superfluous empty namespace attributes */
        .replace(/(?<=[/?]>)(?=<\w+ )/g, '\n    ');  /* Add newlines and indentation between elements */

    if (removeHtmlAndBodyTags) {
        /* Remove HTML-specific tags since this is XML */
        xmlString = xmlString.replace(/<\/?(html|body)[^>]*>/g, '');
    }

    return xmlString;
}


/**
 * Element in the JSON passed to {@link createXmlFromJson}.
 *
 * Every key other than `elemType` and `children` becomes an attribute on the element.
 */
interface XmlJsonElement {
    /** Tag name of the element; defaults to `div`. */
    elemType?: string;
    /** Nested elements; object keys are used as the children's tag names. */
    children?: XmlJsonElements;
    [attribute: string]: string | number | boolean | XmlJsonElements | undefined;
}

/**
 * Either a list of elements, or a map whose keys are used as the elements' tag names.
 */
type XmlJsonElements = Array<XmlJsonElement> | Record<string, XmlJsonElement>;

/**
 * Creates an {@link XMLDocument} from a set of properties in a JSON object/array.
 *
 * @param json - Collection of properties to convert to elements in the XML document.
 * @param [xmlDeclarationProperties] - XML document {@link ProcessingInstruction} options for the root {@code <?xml ?>} comment.
 * @returns Converted XML document object/string.
 */
export function createXmlFromJson(
    json: XmlJsonElements,
    xmlDeclarationProperties: Partial<ProcessingInstruction> & Record<string, string> = {},
) {
    if (!xmlDeclarationProperties.standalone) {
        xmlDeclarationProperties.standalone = 'yes';
    }

    /**
     * Alternative:
     *  - {@code xml.createProcessingInstruction('xml', `version="1.0" encoding="UTF-8" standalone="yes"`)}
     *
     * @see [SO answer on {@code ProcessingInstruction}]{@link https://stackoverflow.com/questions/68801002/add-xml-declaration-to-xml-document-programmatically/68801446#68801446}
     */
    const xml = new DOMParser().parseFromString(
        `<?xml version="1.0" encoding="UTF-8" ${
            Object.entries(xmlDeclarationProperties).map(([ propName, propVal ]) => `${propName}="${propVal}"`).join(' ')
        } ?>`,
        'application/xml',
    );

    xml.body.replaceChildren();  /* Remove <parseerror/> element if present */

    function createXmlChild(
        {
            elemType = 'div',
            children,
            ...attributes
        }: XmlJsonElement,
        parent: Document | Element = xml,
    ) {
        const elem = xml.createElement(elemType);

        Object.entries(attributes).forEach(([ attributeName, attributeVal ]) => {
            elem.setAttribute(attributeName, String(attributeVal));
        });

        if (Array.isArray(children)) {
            children.forEach(nestedChild => {
                createXmlChild(nestedChild, elem);
            });
        } else if (children) {
            Object.entries(children).forEach(([ childElemType, childProps ]) => {
                createXmlChild({
                    elemType: childElemType,
                    ...childProps,
                }, elem);
            });
        }

        // Append to either the top-level <body/> elem or the specified non-body element.
        const appendTarget = (parent instanceof Document && parent.body) || parent;

        appendTarget.appendChild(elem);

        return elem;
    }

    Object.entries(json).map(([ key, val ]) => {
        let xmlChild;

        if (isNaN(Number(key))) {
            // If not an array, use the key as the element type
            xmlChild = createXmlChild({
                elemType: key,
                ...val,
            });
        } else {
            xmlChild = createXmlChild(val);
        }

        return xmlChild;
    });

    return xml;
}


/**
 * Converts an extension of `ArrayBuffer` (e.g. `Uint8Array`) to a hexadecimal string representation.
 *
 * @example <caption>Get the UTF-8 string of an emoji</caption>
 * const emoji = new TextEncoder().encode('some emoji');
 * byteArrayToHexString(emoji);
 * // Output: 'AABBCC'
 *
 * @example <caption>Add spaces between hex entries for easy reading</caption>
 * byteArrayToHexString(myData, { hexDelimiter: ' ' });
 * // Output: 'AA BB CC'
 *
 * @example <caption>Prepend hex entries with your preferred </caption>
 * byteArrayToHexString(myData, { hexPrefix: '0x', hexDelimiter: ' ' });
 * // Output: '0xAA 0xBB 0xCC'
 *
 * @param uint8Array - Buffer to convert to a hex string.
 * @param [options]
 * @param [options.hexPrefix] - Prefix to add to each hex entry (e.g. `0x`, `%00`, etc.).
 * @param [options.hexDelimiter] - Delimiter to use when joining all hex entries as a string (is not prepended to the first hex entry).
 * @param [options.asArray] - Return an array of hex strings instead of one joined string.
 * @returns The hex representation of the buffer.
 *
 * @see [StackOverflow post about encoding emojis/symbols to UTF-8 strings]{@link https://stackoverflow.com/questions/48419167/how-to-convert-one-emoji-character-to-unicode-codepoint-number-in-javascript}
 * @see [StackOverflow post about decoding UTF-8]{@link https://stackoverflow.com/questions/13356493/decode-utf-8-with-javascript}
 */
export function byteArrayToHexString(uint8Array: Array<unknown> | ArrayLike<unknown> | ArrayBuffer | ArrayBufferLike, {
    hexPrefix = '',
    hexDelimiter = '',
    asArray = false,
} = {}) {
    // TODO Support types of ArrayBuffers other than Uint8Array
    // Convert buffer to bytes via spread - Yes, this needs to be cast to an array even though it has its own `.map()` function.
    // Then, convert bytes to readable hex string.
    // @ts-ignore - Assume the arg has an iterator function
    const hexStrings = [ ...uint8Array ].map(byte => byte.toString(16).padStart(2, '0'));
    const hexStringsWithPrefixes = hexStrings.map(hexString => `${hexPrefix}${hexString}`);

    if (asArray) {
        return hexStringsWithPrefixes;
    }

    return hexStringsWithPrefixes.join(hexDelimiter);
}


/**
 * Converts a string of hexadecimal characters to a `Uint8Array` byte array.
 *
 * Every 2 characters is considered 1 array entry.
 *
 * @example <caption>Convert a hex string created from `byteArrayToHexString()` back to a Uint8Array</caption
 * const emoji = new TextEncoder().encode('some emoji');
 * const emojiHexString = byteArrayToHexString(emoji); // e.g. 'AABBCC'
 * const utf8Array = hexStringToByteArray(emojiHexString); // Uint8Array
 * new TextDecoder().decode(utf8Array);
 * // Output: Original 'some emoji' text
 *
 *
 * @param hexString - String of hexadecimal characters to convert to a byte array.
 * @returns Byte array containing the values in the specified hexadecimal string.
 *
 * @see [Hex to byte array StackOverflow post]{@link https://stackoverflow.com/questions/14603205/how-to-convert-hex-string-into-a-bytes-array-and-a-bytes-array-in-the-hex-strin/69980864#69980864}
 */
export function hexStringToByteArray(hexString: string) {
    if (hexString.length % 2 !== 0) {
        throw 'Must have an even number of hex digits to convert to bytes';
    }

    const numBytes = hexString.length / 2;

    const byteArray = Array.from({ length: numBytes }).reduce((uint8Array: Uint8Array, byte, i) => {
        const bytesStr = hexString.substr(i * 2, 2);

        uint8Array[i] = parseInt(bytesStr, 16);

        return uint8Array;
    }, new Uint8Array(numBytes));

    return byteArray;
}


/**
 * Masks the first `numChars` characters of a string with the desired `maskChar` character.
 *
 * If no `maskChar` is an empty string, then this will just remove those characters from the string.
 *
 * @example <caption>Mask the beginning digits of a credit card</caption>
 * maskBeginningChars(creditCardNumber, 4, { maskChar: '*' });
 * // Output: '************1234'
 *
 * @param str - String whose characters will be masked; non-strings will be cast to a string.
 * @param numChars - Number of characters to mask.
 * @param [options]
 * @param [options.maskChar] - Character with which to mask the string.
 * @return The masked string.
 *
 * @see [`padStart()` MDN docs]{@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/padStart}
 */
export function maskBeginningChars(str: string, numChars: number, {
    maskChar = '',
} = {}) {
    str = `${str}`;

    const numEndingChars = -1 * Number(numChars); // For slicing backwards to get the end characters
    const endingChars = str.slice(numEndingChars);

    return endingChars.padStart(str.length, maskChar);
}


/**
 * Converts hyphen-case and snake_case to camelCase.
 *
 * @param str - Hyphen/snake-case string to convert to camelCase.
 * @param [options]
 * @param [options.pascalCase] - Uppercase the first letter to make it PascalCase instead of camelCase.
 * @returns camelCase version of the passed string.
 *
 * @see [String.replace(regex, func)]{@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/replace#specifying_a_function_as_a_parameter}
 */
export function hyphenOrSnakeCaseToCamelCase(str: string, {
    pascalCase = false,
} = {}) {
    const camelCaseStr = str.replace(/[-_]+([^-_])/g, (fullStrMatch, matchGroup) => {
        // One match group: The letter after a hyphen/underscore.
        // Uppercase it and discard the hyphen/underscore.
        return matchGroup.toUpperCase();
    });

    if (pascalCase) {
        return capitalizeFirstLetters(camelCaseStr);
    }

    return camelCaseStr;
}


/**
 * Converts string from camelCase to hyphen-case or snake_case.
 *
 * @param str - camelCase string to convert.
 * @param [options]
 * @param [options.snakeCase] - Convert to snake_case instead of hyphen-case.
 * @returns Converted string.
 */
export function camelCaseToHyphenOrSnakeCase(str: string, {
    snakeCase = false,
} = {}) {
    return str.replace(/(?<=[a-z])([A-Z])/g, matchGroup => {
        return (snakeCase ? '_' : '-') + matchGroup.toLowerCase();
    });
}


/**
 * Capitalizes the first `numChars` characters of a string.
 *
 * @param str - String to capitalize.
 * @param [options]
 * @param [options.numChars] - Number of characters to capitalize.
 * @returns The string with the desired number of characters capitalized.
 */
export function capitalizeFirstLetters(str: string, {
    numChars = 1,
} = {}) {
    return str.replace(new RegExp(`^(.{0,${numChars}})`), (fullStrMatch, matchGroup) => {
        // One match group: The first `numChars` of the string.
        return matchGroup.toUpperCase();
    });
}


/**
 * Replaces the specified match group with the desired string.
 *
 * @example <caption>Change TypeScript file extensions to JavaScript</caption>
 * replaceStringsContent(
 *     [ 'a.ts', 'b.ts.ext', 'c.tsx', 'd.tsx.ext' ],
 *     /\.(t)s(?:$|x?|\.)/,
 *     'j',
 * )
 * // Results in a string array of the form `(.*).js(x)?(.ext)?`
 * // [ 'a.js', 'b.js.ext', 'c.jsx', 'd.jsx.ext' ]
 *
 * @param stringsToModify - Strings in which to execute the replacement.
 * @param toReplaceMatcher - Regex with match group to replace.
 * @param replacement - Text with which the match group should be replaced.
 */
export function replaceStringsContent(
    stringsToModify: string | string[],
    toReplaceMatcher: Parameters<string['replace']>[0],
    replacement: Parameters<string['replace']>[1],
) {
    const modifyString = (str: string) => str.replace(toReplaceMatcher, (fullMatch, matchGroupToReplace, matchGroupNumber, fullStr) =>
        fullMatch.replace(matchGroupToReplace, replacement),
    );

    if (typeof stringsToModify === 'string') {
        return modifyString(stringsToModify);
    }

    return stringsToModify.map(modifyString);
}


/**
 * Parses string content from template strings into a single, final string.
 *
 * @example Sample usage
 * const parsedString = parseStringTemplate`My string that I want to parse for ${reasons}`;
 *
 * @param templateStrings - Template string that was split into an array of parts from JS engine parsing.
 * @param substitutions - String content added to the template string via `${}`.
 * @returns Final parsed string.
 *
 * @see [Example: Creating data URIs via template strings]{@link https://2ality.com/2019/10/eval-via-import.html#creating-data-uris-via-tagged-templates}
 */
function parseStringTemplate(templateStrings: TemplateStringsArray, ...substitutions: unknown[]) {
    /**
     * The template string array always has 1 more entry in it than the substitutions array,
     * where the first and last entry in `templateStrings.raw` are the first/last non-substituted
     * (i.e. not string values injected via `${}`) string content.
     *
     * e.g.
     *      myTemplate`templateEntry1 ${subEntry1} templateEntry2 ${subEntry2} templateEntry3`
     * produces
     *      templateStrings.raw = [ 'templateEntry1 ', 'templateEntry2 ', 'templateEntry3' ]
     *      substitutions = [ subEntry1, subEntry2 ]
     *
     * @see [Template strings breakdown]{@link https://exploringjs.com/impatient-js/ch_template-literals.html#template-strings-cooked-vs-raw}
     * @see [Example `import()` call using template strings]{@link https://2ality.com/2019/10/eval-via-import.html#creating-data-uris-via-tagged-templates}
     */
    const parsedAndEscapedString = templateStrings.raw[0] + substitutions.map((sub, i) => sub + templateStrings.raw[i + 1]);

    return parsedAndEscapedString;
}


/*
 * Useful description of RegExp flags: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_Expressions#advanced_searching_with_flags
 * d - Generate indices for substring matches. (RegExp.prototype.hasIndices)
 * m - Multi-line search. (RegExp.prototype.multiline)
 * s - Allows . to match newline characters. (RegExp.prototype.dotAll)
 * g - Global search. (RegExp.prototype.global)
 * i - Case-insensitive search. (RegExp.prototype.ignoreCase)
 * u - "unicode"; treat a pattern as a sequence of unicode code points. (RegExp.prototype.unicode)
 * y - Perform a "sticky" search that matches starting at the current position in the target string. See [sticky]{@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/sticky}.
 */

/**
 * Extracts all quoted strings nested within a single string.
 *
 * @param str - String from which to extract quoted string content.
 * @returns All quoted strings.
 */
export function extractQuotedStrings(str: string) {
    /**
     * (quote)
     * (non-capturing group since we don't care about the inner content without the outer strings
     *   either:
     *     anything that is not a quote nor a backslash - NOTE cannot use capture groups in [] or [^]
     *     anything after a backslash (including quotes b/c escaping them keeps them in the string)
     *     any number of newlines (since strings can span multiple lines)
     * ) - any number of repetitions (allows empty and filled strings)
     * the same quote that began the string
     *
     * @type {RegExp}
     */
    const quotedStringRegex = /(['"])(?:(?!\1|\\).|\\.|\n*)*\1/g; // change \1 to \2 if nesting this whole regex inside another group of parentheses

    return str.match(quotedStringRegex);
}


/**
 * Gets all the letters of the english alphabet.
 *
 * @param [options]
 * @param [options.lowercase=true] - If lowercase letters should be included.
 * @param [options.uppercase=true] - If uppercase letters should be included.
 */
export function getEnglishAlphabet({
    lowercase = true,
    uppercase = true,
} = {}) {
    const getUpperOrLowerCaseAlphabetFromA = (startCharCode: number) => Array.from({ length: 26 })
        .map((nul, index) => index + startCharCode)
        .map(charCode => String.fromCharCode(charCode));
    const alphabetLowercase = getUpperOrLowerCaseAlphabetFromA('a'.charCodeAt(0));
    const alphabetUppercase = getUpperOrLowerCaseAlphabetFromA('A'.charCodeAt(0));

    if (lowercase && uppercase) {
        return [ ...alphabetLowercase, ...alphabetUppercase ];
    }

    if (lowercase) {
        return alphabetLowercase;
    }

    if (uppercase) {
        return alphabetUppercase;
    }
}
