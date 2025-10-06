(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-PROPOSAL-ID u101)
(define-constant ERR-INVALID-MILESTONE u102)
(define-constant ERR-FUNDS-INSUFFICIENT u103)
(define-constant ERR-PROOF-INVALID u104)
(define-constant ERR-DISBURSEMENT-FAILED u105)
(define-constant ERR-PROPOSAL-NOT-APPROVED u106)
(define-constant ERR-MILESTONE-NOT-DUE u107)
(define-constant ERR-ORACLE-NOT-VERIFIED u108)
(define-constant ERR-AUDIT-FAILED u109)
(define-constant ERR-INVALID-AMOUNT u110)
(define-constant ERR-INVALID-RECIPIENT u111)
(define-constant ERR-LOCK-FAILED u112)
(define-constant ERR-REVERT-FAILED u113)
(define-constant ERR-MAX-MILESTONES-EXCEEDED u114)
(define-constant ERR-INVALID-TRIGGER u115)
(define-constant ERR-INVALID-PERCENTAGE u116)
(define-constant ERR-INVALID-TIMESTAMP u117)
(define-constant ERR-INVALID-STATUS u118)
(define-constant ERR-INVALID-ORACLE-DATA u119)
(define-constant ERR-INVALID-POOL u120)
(define-constant ERR-INVALID-AUDIT u121)
(define-constant ERR-INVALID-UPDATE u122)
(define-constant ERR-MAX-PROPOSALS-EXCEEDED u123)
(define-constant ERR-INVALID-GRACE-PERIOD u124)
(define-constant ERR-INVALID-PENALTY u125)

(define-data-var next-milestone-id uint u0)
(define-data-var max-milestones uint u10)
(define-data-var disbursement-fee uint u100)
(define-data-var oracle-contract (optional principal) none)
(define-data-var pool-contract (optional principal) none)
(define-data-var audit-contract (optional principal) none)
(define-data-var grace-period uint u144)
(define-data-var penalty-rate uint u5)

(define-map proposals
  uint
  {
    recipient: principal,
    total-amount: uint,
    milestones: uint,
    approved: bool,
    timestamp: uint,
    status: bool,
    current-milestone: uint,
    locked-amount: uint,
    disbursed-amount: uint
  }
)

(define-map milestones
  { proposal-id: uint, milestone-id: uint }
  {
    amount: uint,
    proof-hash: (buff 32),
    due-block: uint,
    verified: bool,
    percentage: uint,
    trigger-type: (string-utf8 50),
    oracle-data: (optional (buff 128))
  }
)

(define-map disbursements
  uint
  {
    proposal-id: uint,
    milestone-id: uint,
    amount: uint,
    timestamp: uint,
    recipient: principal
  }
)

(define-map proposal-updates
  uint
  {
    update-timestamp: uint,
    updater: principal,
    new-status: bool
  }
)

(define-read-only (get-proposal (id uint))
  (map-get? proposals id)
)

(define-read-only (get-milestone (proposal-id uint) (milestone-id uint))
  (map-get? milestones { proposal-id: proposal-id, milestone-id: milestone-id })
)

(define-read-only (get-disbursement (id uint))
  (map-get? disbursements id)
)

(define-read-only (get-proposal-update (id uint))
  (map-get? proposal-updates id)
)

(define-private (validate-amount (amount uint))
  (if (> amount u0)
      (ok true)
      (err ERR-INVALID-AMOUNT))
)

(define-private (validate-recipient (recipient principal))
  (if (not (is-eq recipient tx-sender))
      (ok true)
      (err ERR-INVALID-RECIPIENT))
)

(define-private (validate-milestone-id (id uint))
  (if (<= id (var-get max-milestones))
      (ok true)
      (err ERR-MAX-MILESTONES-EXCEEDED))
)

(define-private (validate-percentage (pct uint))
  (if (and (> pct u0) (<= pct u100))
      (ok true)
      (err ERR-INVALID-PERCENTAGE))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-trigger (trigger (string-utf8 50)))
  (if (or (is-eq trigger "time") (is-eq trigger "oracle") (is-eq trigger "manual"))
      (ok true)
      (err ERR-INVALID-TRIGGER))
)

(define-private (validate-oracle-data (data (optional (buff 128))))
  (match data d
    (if (> (len d) u0)
        (ok true)
        (err ERR-INVALID-ORACLE-DATA))
    (ok true))
)

(define-private (validate-status (status bool))
  (ok true)
)

(define-private (validate-grace-period (period uint))
  (if (<= period u720)
      (ok true)
      (err ERR-INVALID-GRACE-PERIOD))
)

(define-private (validate-penalty (rate uint))
  (if (<= rate u10)
      (ok true)
      (err ERR-INVALID-PENALTY))
)

(define-public (set-oracle-contract (contract principal))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (var-set oracle-contract (some contract))
    (ok true)
  )
)

(define-public (set-pool-contract (contract principal))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (var-set pool-contract (some contract))
    (ok true)
  )
)

(define-public (set-audit-contract (contract principal))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (var-set audit-contract (some contract))
    (ok true)
  )
)

(define-public (set-grace-period (period uint))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (try! (validate-grace-period period))
    (var-set grace-period period)
    (ok true)
  )
)

(define-public (set-penalty-rate (rate uint))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (try! (validate-penalty rate))
    (var-set penalty-rate rate)
    (ok true)
  )
)

(define-public (set-max-milestones (max uint))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (asserts! (> max u0) (err ERR-INVALID-UPDATE))
    (var-set max-milestones max)
    (ok true)
  )
)

(define-public (set-disbursement-fee (fee uint))
  (begin
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (asserts! (>= fee u0) (err ERR-INVALID-AMOUNT))
    (var-set disbursement-fee fee)
    (ok true)
  )
)

(define-private (call-pool-transfer (amount uint) (recipient principal))
  (contract-call? (unwrap! (var-get pool-contract) (err ERR-INVALID-POOL)) transfer amount tx-sender recipient)
)

(define-private (call-oracle-verify (data (buff 128)))
  (contract-call? (unwrap! (var-get oracle-contract) (err ERR-ORACLE-NOT-VERIFIED)) verify-data data)
)

(define-private (call-audit-log (proposal-id uint) (milestone-id uint) (amount uint))
  (contract-call? (unwrap! (var-get audit-contract) (err ERR-INVALID-AUDIT)) log-disbursement proposal-id milestone-id amount tx-sender)
)

(define-public (lock-funds (proposal-id uint) (amount uint))
  (let ((proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID))))
    (asserts! (get approved proposal) (err ERR-PROPOSAL-NOT-APPROVED))
    (asserts! (is-eq (get status proposal) true) (err ERR-INVALID-STATUS))
    (try! (validate-amount amount))
    (asserts! (>= (get locked-amount proposal) amount) (err ERR-FUNDS-INSUFFICIENT))
    (map-set proposals proposal-id (merge proposal { locked-amount: (+ (get locked-amount proposal) amount) }))
    (print { event: "funds-locked", proposal-id: proposal-id, amount: amount })
    (ok true)
  )
)

(define-public (disburse-funds (proposal-id uint) (milestone-id uint) (proof (buff 32)))
  (let (
    (proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID)))
    (milestone (unwrap! (get-milestone proposal-id milestone-id) (err ERR-INVALID-MILESTONE)))
  )
    (asserts! (get approved proposal) (err ERR-PROPOSAL-NOT-APPROVED))
    (asserts! (>= block-height (get due-block milestone)) (err ERR-MILESTONE-NOT-DUE))
    (asserts! (is-eq (get current-milestone proposal) milestone-id) (err ERR-INVALID-MILESTONE))
    (asserts! (is-eq (get proof-hash milestone) (sha256 proof)) (err ERR-PROOF-INVALID))
    (let ((amount (get amount milestone)))
      (try! (validate-amount amount))
      (try! (call-pool-transfer amount (get recipient proposal)))
      (try! (call-audit-log proposal-id milestone-id amount))
      (map-set milestones { proposal-id: proposal-id, milestone-id: milestone-id } (merge milestone { verified: true }))
      (map-set proposals proposal-id (merge proposal {
        disbursed-amount: (+ (get disbursed-amount proposal) amount),
        current-milestone: (+ milestone-id u1)
      }))
      (print { event: "funds-disbursed", proposal-id: proposal-id, milestone-id: milestone-id, amount: amount })
      (ok amount)
    )
  )
)

(define-public (verify-milestone (proposal-id uint) (milestone-id uint) (oracle-data (optional (buff 128))))
  (let (
    (milestone (unwrap! (get-milestone proposal-id milestone-id) (err ERR-INVALID-MILESTONE)))
  )
    (asserts! (is-eq (get trigger-type milestone) "oracle") (err ERR-INVALID-TRIGGER))
    (try! (validate-oracle-data oracle-data))
    (match oracle-data d
      (try! (as-contract (call-oracle-verify d)))
      (err ERR-INVALID-ORACLE-DATA)
    )
    (map-set milestones { proposal-id: proposal-id, milestone-id: milestone-id } (merge milestone { verified: true }))
    (print { event: "milestone-verified", proposal-id: proposal-id, milestone-id: milestone-id })
    (ok true)
  )
)

(define-public (revert-funds (proposal-id uint))
  (let ((proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID))))
    (asserts! (is-eq tx-sender (get recipient proposal)) (err ERR-NOT-AUTHORIZED))
    (asserts! (> (get locked-amount proposal) (get disbursed-amount proposal)) (err ERR-FUNDS-INSUFFICIENT))
    (let ((remaining (- (get locked-amount proposal) (get disbursed-amount proposal))))
      (try! (call-pool-transfer remaining tx-sender))
      (map-set proposals proposal-id (merge proposal { status: false, locked-amount: u0 }))
      (print { event: "funds-reverted", proposal-id: proposal-id, amount: remaining })
      (ok remaining)
    )
  )
)

(define-public (add-milestone
  (proposal-id uint)
  (amount uint)
  (due-block uint)
  (percentage uint)
  (trigger-type (string-utf8 50))
  (oracle-data (optional (buff 128)))
)
  (let (
    (proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID)))
    (next-id (var-get next-milestone-id))
  )
    (asserts! (is-eq tx-sender (get recipient proposal)) (err ERR-NOT-AUTHORIZED))
    (try! (validate-amount amount))
    (try! (validate-timestamp due-block))
    (try! (validate-percentage percentage))
    (try! (validate-trigger trigger-type))
    (try! (validate-oracle-data oracle-data))
    (asserts! (< next-id (var-get max-milestones)) (err ERR-MAX-MILESTONES-EXCEEDED))
    (map-set milestones { proposal-id: proposal-id, milestone-id: next-id }
      {
        amount: amount,
        proof-hash: (sha256 (concat (unwrap-panic (to-consensus-buff? proposal-id)) (unwrap-panic (to-consensus-buff? next-id)))),
        due-block: due-block,
        verified: false,
        percentage: percentage,
        trigger-type: trigger-type,
        oracle-data: oracle-data
      }
    )
    (var-set next-milestone-id (+ next-id u1))
    (print { event: "milestone-added", proposal-id: proposal-id, milestone-id: next-id })
    (ok next-id)
  )
)

(define-public (update-proposal-status (proposal-id uint) (new-status bool))
  (let ((proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID))))
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (try! (validate-status new-status))
    (map-set proposals proposal-id (merge proposal { status: new-status }))
    (map-set proposal-updates proposal-id
      {
        update-timestamp: block-height,
        updater: tx-sender,
        new-status: new-status
      }
    )
    (print { event: "proposal-updated", id: proposal-id, status: new-status })
    (ok true)
  )
)

(define-public (init-proposal
  (recipient principal)
  (total-amount uint)
  (milestones uint)
)
  (let ((next-id (len (map-get? proposals))))
    (try! (validate-recipient recipient))
    (try! (validate-amount total-amount))
    (try! (validate-milestone-id milestones))
    (map-set proposals next-id
      {
        recipient: recipient,
        total-amount: total-amount,
        milestones: milestones,
        approved: false,
        timestamp: block-height,
        status: true,
        current-milestone: u0,
        locked-amount: u0,
        disbursed-amount: u0
      }
    )
    (print { event: "proposal-initiated", id: next-id })
    (ok next-id)
  )
)

(define-public (approve-proposal (proposal-id uint))
  (let ((proposal (unwrap! (map-get? proposals proposal-id) (err ERR-INVALID-PROPOSAL-ID))))
    (asserts! (is-eq tx-sender contract-caller) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (get approved proposal)) (err ERR-PROPOSAL-NOT-APPROVED))
    (map-set proposals proposal-id (merge proposal { approved: true }))
    (print { event: "proposal-approved", id: proposal-id })
    (ok true)
  )
)

(define-read-only (get-next-milestone-id)
  (ok (var-get next-milestone-id))
)

(define-read-only (is-proposal-approved (id uint))
  (match (map-get? proposals id)
    p (ok (get approved p))
    (err ERR-INVALID-PROPOSAL-ID)
  )
)