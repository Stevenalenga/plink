import { AppError, isAuthError, responseErrorMessage, userFacingMessage } from "@/lib/error-manager"

describe("error manager", () => {
  it("keeps a message that was written for a person", () => {
    expect(userFacingMessage("Title and description are required", 400)).toBe(
      "Title and description are required",
    )
  })

  it("replaces a database failure with a plain sentence", () => {
    expect(userFacingMessage('duplicate key value violates unique constraint "users_email_key"', 500)).toBe(
      "Something went wrong. Please try again.",
    )
  })

  it("uses the status when the failure has no usable message", () => {
    expect(userFacingMessage("", 404)).toBe("We couldn't find that.")
    expect(userFacingMessage("JWT expired", 401)).toBe("Sign in to continue.")
    expect(userFacingMessage("Failed to fetch")).toBe("Check your connection and try again.")
    expect(userFacingMessage("Internal server error", 429)).toBe("Too many attempts. Wait a moment and try again.")
  })

  it("hides tokens and stack traces", () => {
    expect(userFacingMessage("Bad token eyJabcdefghij.eyJabcdefghij.signature12")).toBe(
      "Something went wrong. Please try again.",
    )
    expect(userFacingMessage("TypeError: Cannot read properties of undefined\n    at save (app/page.tsx:12:3)")).toBe(
      "Something went wrong. Please try again.",
    )
  })

  it("leaves auth sentinels on the API response", () => {
    expect(responseErrorMessage("Unauthorized", 401)).toBe("Unauthorized")
    expect(responseErrorMessage("Invalid token", 401)).toBe("Invalid token")
    expect(responseErrorMessage("relation \"locations\" does not exist", 500)).toBe(
      "Something went wrong. Please try again.",
    )
  })

  it("recognizes a failed sign-in from the status", () => {
    expect(isAuthError(new AppError("Sign in to continue.", 401, "Unauthorized"))).toBe(true)
    expect(isAuthError(new AppError("Title and description are required", 400))).toBe(false)
  })
})
