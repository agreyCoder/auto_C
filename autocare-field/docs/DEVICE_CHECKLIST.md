# Checks requiring configured Supabase and devices

1. Apply SQL on a disposable Supabase instance and run the development seed. Confirm two different workers cannot read each other's private documents, earnings or jobs through REST.
2. Run the optional network race with fresh offers. Exactly one client must accept; the loser must receive an error. Test offline, unapproved and expired-offer acceptance separately.
3. On Android/iOS, sign up, confirm email, restore a session after restart, reset password through the custom scheme and sign out. Verify worker profile loading finishes before routing to registration.
4. Submit role-specific documents. Reject with a reason, resubmit, then approve using an admin. Test changing a worker's permission through a malicious direct table update; it must fail.
5. Go online, accept, navigate and record arrival with GPS. Deny location permission and verify the manual-reason flow. Leave the screen/background the app and confirm sharing stops. Verify another worker cannot read location.
6. Save a draft offline, restart the app and reconnect. Retry a queued note and verify its UUID occurs once. Finish the checklist; test extra-charge rejection and approval through a customer account. The amount must stay unchanged before approval.
7. Upload before/after photos and message attachments. Expired signed links must fail; access by unrelated accounts must fail. Test camera and file-size limits.
8. Complete work; payment must remain pending. Confirm through a customer. Try mobile payment spoofing; only a verified backend/admin may settle. Compare integer worker-share calculations and payout allocation against SQL.
9. Test more than 30 history/messages/earnings rows, load-more behavior, and server summaries. Test Realtime reconnect after airplane mode. Search currently loaded history and load older pages when needed.
10. Exercise Swahili/English, long names, large system fonts and narrow screens. Verify outdoor readability and tap targets. Test notification preferences and configured support email.
11. Before production, add independently verified gateway/payout adapters, push delivery, scheduled location cleanup, storage retention, administrator monitoring, and paid-payout refund reconciliation. Complete native builds and physical-device QA; Metro export alone is not a signed native binary.
