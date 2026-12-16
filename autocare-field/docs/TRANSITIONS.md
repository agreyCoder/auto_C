# Server-enforced state transitions

| Actor                           | From                                         | To                  | Conditions                                                                                        |
| ------------------------------- | -------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| Admin / own-business manager    | requested                                    | offered             | Eligible worker, 1–30 minute deadline                                                             |
| Offered worker                  | offered                                      | accepted            | Atomic lock, own unexpired offer, online, approval, skills, area, membership; no other active job |
| Assigned approved worker        | accepted                                     | en_route            | Active worker relationship                                                                        |
| Assigned approved worker        | en_route                                     | arrived             | Available GPS or manual reason                                                                    |
| Assigned approved worker        | arrived                                      | in_progress         | Authorized active assignment                                                                      |
| Assigned approved worker        | in_progress                                  | awaiting_approval   | Immutable extra-charge proposal                                                                   |
| Customer                        | awaiting_approval                            | in_progress         | Approve or reject proposal; only approved amount added                                            |
| Assigned approved worker        | in_progress                                  | work_completed      | All checklist items done, completion summary, no pending charge                                   |
| Customer                        | work_completed                               | customer_confirmed  | Customer owns job                                                                                 |
| Admin                           | work_completed                               | customer_confirmed  | Documented exception reason of 10+ characters                                                     |
| Trusted payment backend / admin | customer_confirmed                           | closed              | Independently verified payment and reference; earnings calculated once                            |
| Customer                        | requested / offered / accepted               | cancelled           | Before travel starts                                                                              |
| Own-business manager / admin    | nonterminal active states                    | cancelled           | Provider cancellation                                                                             |
| Own-business manager / admin    | requested / offered                          | expired             | Dispatch timeout                                                                                  |
| Customer                        | work_completed / customer_confirmed / closed | disputed            | Reason required                                                                                   |
| Trusted payment backend / admin | verified payment                             | refunded / disputed | Original earnings retained; reconciliation may be needed                                          |

Declining an offer changes that offer to `declined` without cancelling the customer's job. Competing offers expire on acceptance. Expired deadlines cannot be accepted even if a maintenance process has not updated the offer's stored status. Re-offering an expired job requires provider/admin operational review; no automatic re-dispatch is implemented.

Payment has a separate pending / processing / verified / failed / refunded state. Work completion cannot change it. Payout pending / paid / failed is also separate from job payment.
