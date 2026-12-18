export type EmailExtractErrorCode = "binary" | "unsupported-format" | "too-large"

export class EmailExtractError extends Error {
    readonly code: EmailExtractErrorCode
    /** For unsupported-format and binary: what the bytes look like ("xlsx", "zip", "pdf", "image", "gzip", "xls", "binary"). */
    readonly detected?: string

    constructor(code: EmailExtractErrorCode, message: string, detected?: string, options?: ErrorOptions) {
        super(message, options)
        this.name = new.target.name
        this.code = code
        this.detected = detected
    }
}
