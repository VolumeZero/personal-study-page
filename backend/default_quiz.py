import json


DEFAULT_QUIZ = json.loads(
    r'''
{
  "id": "cabling-safety-2026",
  "title": "Cabling Industry & Workplace Safety",
  "category": "ICT / Networking",
  "description": "Review the cabling-industry and workplace-safety questions from your 2026 quiz.",
  "source": "Cabling Industry And Workplace Safety Quiz 2026.pdf",
  "answerKeyNote": "The PDF contains questions but no answer key. Most answers below are inferred from the question wording and general cabling knowledge; questions 7 and 11 are left for review against your course notes. Question 2 also has two plausible safety choices, so check the intended answer with your instructor.",
  "questions": [
    {
      "id": "q1",
      "type": "multiple-choice",
      "text": "To ensure safety when working with fiber optics, you should always ensure that you…",
      "options": ["Wear safety shoes", "Wear a mask", "Wear safety glasses", "Wear gloves"],
      "answer": "Wear safety glasses",
      "explanation": "Safety glasses help protect eyes from tiny fiber shards."
    },
    {
      "id": "q2",
      "type": "multiple-choice",
      "text": "When working with ladders in the lab, you should…",
      "options": ["Always make sure there is caution tape and cones around your ladder", "Climb and descend recklessly", "Stand on the top step", "Never leave tools on top of the ladder"],
      "answer": "Always make sure there is caution tape and cones around your ladder",
      "explanation": "This is the likely intended answer, but keeping tools off a ladder is also sound safety practice. The source question has more than one defensible choice."
    },
    {
      "id": "q3",
      "type": "multiple-choice",
      "text": "To ensure workplace safety, you should always…",
      "options": ["Survey the work area beforehand", "Locate fire extinguishers", "Use fire-rated cabling in plenum areas", "All of the above"],
      "answer": "All of the above",
      "explanation": "Each listed measure contributes to a safer work environment."
    },
    {
      "id": "q4",
      "type": "boolean",
      "text": "Voice and data wiring works with high voltage.",
      "options": ["True", "False"],
      "answer": "False",
      "explanation": "Voice and data cabling is generally low-voltage wiring."
    },
    {
      "id": "q5",
      "type": "multiple-choice",
      "text": "What should you do if a fire occurs in the lab that cannot be quickly and safely extinguished?",
      "options": ["Activate the fire alarm", "Fight the fire by yourself", "Do nothing", "All of the above"],
      "answer": "Activate the fire alarm",
      "explanation": "Raise the alarm and follow your facility's emergency procedures; do not take unsafe risks."
    },
    {
      "id": "q6",
      "type": "multiple-choice",
      "text": "What does CSA stand for?",
      "options": ["Cabling Standards Association", "Canadian Safety Association", "Cabling Systems Architecture", "Canadian Standards Association"],
      "answer": "Canadian Standards Association"
    },
    {
      "id": "q7",
      "type": "short-answer",
      "text": "Which code does your course say takes precedence over provincial codes?",
      "manualReview": true,
      "reviewPrompt": "Check the code name stated in your lecture or course materials. The PDF does not provide the answer.",
      "explanation": "This answer depends on the specific course material and jurisdiction; confirm it with your instructor or notes."
    },
    {
      "id": "q8",
      "type": "short-answer",
      "text": "What is a complete system of cabling and associated hardware that provides a comprehensive voice and data infrastructure called?",
      "answer": ["Structured cabling system", "Structured cabling"],
      "explanation": "The term used in the question is a structured cabling system."
    },
    {
      "id": "q9",
      "type": "boolean",
      "text": "Everything between a switch port and a network interface card (NIC) is considered a passive component when referring to structured cabling.",
      "options": ["True", "False"],
      "answer": "True"
    },
    {
      "id": "q10",
      "type": "multiple-choice",
      "text": "Although all of the following technologies use structured cabling, which are we primarily concerned with?",
      "options": ["Voice and Data", "Access Control and Security", "Video Surveillance and Home Theatre", "Distributed Audio and Video"],
      "answer": "Voice and Data"
    },
    {
      "id": "q11",
      "type": "short-answer",
      "text": "Name two ways a person could be involved with the structured cabling industry, as described in the PPT lecture.",
      "manualReview": true,
      "reviewPrompt": "Compare your two examples with the roles listed in your PPT lecture. The lecture was not included with the PDF.",
      "explanation": "This question explicitly refers to a separate lecture that was not provided, so self-check against your course slides."
    },
    {
      "id": "q12",
      "type": "boolean",
      "text": "The job of a cable installer is to provide non-functional, technically inaccurate, untested, and undocumented cabling.",
      "options": ["True", "False"],
      "answer": "False",
      "explanation": "Installations should be functional, accurate, tested, and documented."
    },
    {
      "id": "q13",
      "type": "multiple-choice",
      "text": "Which tool should you use to check an electrical outlet for the presence or absence of voltage?",
      "options": ["UTP Cable Tester", "Tone Generator Tester", "Multi-meter Tester", "Fiber Optic Tester"],
      "answer": "Multi-meter Tester",
      "explanation": "Use an appropriately rated meter and follow electrical-safety procedures."
    },
    {
      "id": "q14",
      "type": "short-answer",
      "text": "What devices stop the flow of electrons and reduce the hazard of electrical shock and fire, protecting personnel, buildings, and equipment?",
      "answer": ["Circuit breakers and fuses", "Fuses and circuit breakers", "Circuit breakers", "Fuses"],
      "explanation": "The likely expected examples are fuses and circuit breakers; check your lecture wording."
    },
    {
      "id": "q15",
      "type": "short-answer",
      "text": "What is the noise from electrical circuits or devices, which can interfere with and distort data signals, called?",
      "answer": ["Electromagnetic interference", "Electromagnetic interference EMI", "EMI", "Electrical interference"],
      "explanation": "This is commonly called electromagnetic interference (EMI)."
    }
  ]
}
'''
)
