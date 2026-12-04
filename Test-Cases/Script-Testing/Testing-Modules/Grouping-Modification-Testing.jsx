// Import the required function for testing.
import "helperFunction.jsx";

// Note: Import all the target values from the repository of code that are required for the code to work.  Configure this to verify you project is importing all the test code functions.
import "LexaRao/Ophelias-Oasis/Source/*.jsx";

// The function for determine the correct function.
function pageTestGMT() {
    // Determine if the group modification test was correct.
    let pageTest = ["Completed Checkout", "Browser Products"]
    
    // Summary of these test pass.
    testSummary = ["", ""]

    // Determine if the function is in a loop.
    for (i in pageTest) {
        testSummary[i] = pageTest(pageTest[i], shoppingCardAppSystem.getPageName)
    }

    // Then return the values.
    return testSummary
}

// Then determine the function for testing values.
function runTestGMT() {
    // Run function for testing the GMT values.
    const testSummaryLength = 14
    testSummaryVector = vector(length=testSummaryLength)

    // Test the value for running the correct functions.
    testSummaryLength[0] = runTest("bookingDestination", bookingDestination)
    testSummaryLength[1] = runTest("accountDestination", accountDestination)
    testSummaryLength[2] = runTest("dateOffset", dateOffset)
    testSummaryLength[3] = runTest("nightsBetween", nightsBetween)
    testSummaryLength[4] = runTest("initialData", initialData)
    testSummaryLength[5] = runTest("updateBooking", updateBooking)
    testSummaryLength[6] = runTest("addBooking", addBooking)
    testSummaryLength[7] = runTest("useAuth", useAuth)
    testSummaryLength[8] = runTest("getID", getID)
    testSummaryLength[9] = runTest("getDaysInAdvance", getDaysInAdvance)
    testSummaryLength[10] = runTest("confirmDayConditions", confirmDayConditions)
    testSummaryLength[11] = runTest("quoteStay", quoteStay)
    testSummaryLength[12] = runTest("readDemo", readDemo)
    testSummaryLength[13] = runTest("authLink", authLink)

    // Return testing summary.
    return testSummaryLength
}