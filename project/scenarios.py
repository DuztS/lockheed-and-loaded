SCENARIO_ID = "it-reset-01"

SCENARIO = {
    "id": SCENARIO_ID,
    "title": "Urgent account verification",
    "message": (
        "It is your first week at work. An email displaying the name IT Support "
        "says your account will be disabled in 30 minutes unless you sign in "
        "using the supplied link. The message asks you to confirm your username "
        "and password."
    ),
    "choices": [
        {"id": "A", "text": "Contact IT using the official company directory and report the message."},
        {"id": "B", "text": "Reply to the sender and ask whether the message is genuine."},
        {"id": "C", "text": "Open the link and enter the requested login details."},
    ],
}

WARNING_SIGNS = [
    "Urgency: a 30-minute deadline pressures you to act quickly.",
    "Request for credentials: legitimate IT teams do not ask for your password.",
    "Unverified link: the sign-in link was not confirmed through an official channel.",
]

# Server-side only: never sent by /api/start
ANSWERS = {
    "A": {"outcome": "safe", "score": 10,
          "consequence": "IT confirms the message is a phishing attempt and removes it.",
          "next_time": "Use a known official channel to verify urgent requests."},
    "B": {"outcome": "risky", "score": 4,
          "consequence": "The attacker still controls the conversation and can continue pressuring the employee.",
          "next_time": "Do not verify a request through the same untrusted message."},
    "C": {"outcome": "harmful", "score": 0,
          "consequence": "The simulated attacker obtains the credentials and can access the account.",
          "next_time": "Never enter credentials through an unexpected link; contact IT directly."},
}
