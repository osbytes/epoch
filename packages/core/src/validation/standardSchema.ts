/**
 * Minimal copy of the Standard Schema v1 interface (https://standardschema.dev).
 *
 * The spec asks libraries to copy these types rather than depend on a package,
 * so Epoch Flow accepts Zod (3.24+ and 4), Valibot, ArkType and any other
 * compliant validator without importing one.
 */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly '~standard': StandardSchemaProps<Input, Output>
}

/** The `~standard` property every compliant schema exposes. */
export interface StandardSchemaProps<Input = unknown, Output = Input> {
  readonly version: 1
  readonly vendor: string
  readonly validate: (
    value: unknown
  ) => StandardResult<Output> | Promise<StandardResult<Output>>
  readonly types?: StandardTypes<Input, Output> | undefined
}

/** Result of a Standard Schema validation. */
export type StandardResult<Output> =
  | StandardSuccessResult<Output>
  | StandardFailureResult

/** Successful validation result. */
export interface StandardSuccessResult<Output> {
  readonly value: Output
  readonly issues?: undefined
}

/** Failed validation result. */
export interface StandardFailureResult {
  readonly issues: ReadonlyArray<StandardIssue>
}

/** One validation issue. */
export interface StandardIssue {
  readonly message: string
  readonly path?: ReadonlyArray<PropertyKey | StandardPathSegment> | undefined
}

/** A path segment wrapped in an object, as some validators report it. */
export interface StandardPathSegment {
  readonly key: PropertyKey
}

/** Static type carrier for a schema's input and output types. */
export interface StandardTypes<Input, Output> {
  readonly input: Input
  readonly output: Output
}

/** The type a schema accepts (form values). */
export type InferInput<Schema extends StandardSchemaV1> = NonNullable<
  Schema['~standard']['types']
>['input']

/** The type a schema produces after parsing (submitted data). */
export type InferOutput<Schema extends StandardSchemaV1> = NonNullable<
  Schema['~standard']['types']
>['output']
