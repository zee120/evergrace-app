# Mini-Project 1 — Summary

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

For my final project, I am leaning toward the skill-progression feature. The idea is that members complete the required lessons in their current level before unlocking the next one. I chose this feature because it gives members a clear order to follow and connects to the lesson-completion information already stored in EverGrace. The exact completion rule would still need to be confirmed with Jujutsu Society.

This mini-project helped me understand how the different parts of the app work together. Looking at the Prisma schema made the difference between a model and an individual record clearer to me. I also learned that a list relationship, such as a user's progress, connects to records in another table rather than storing a list directly in the user table.

Tracing the follow feature helped me understand the four layers. The components show the buttons, queries read the data, actions make changes, and domain functions define the rules. Following the request from the browser to the server also helped me see what happens after a user clicks a button.

Writing the use case and misuse case made me think about more than the normal steps. For example, hiding a locked level's button would not be enough because someone could try opening its URL directly. The server also needs to check the member's progress. Overall, this project confirmed my interest in the skill-progression feature and helped me understand what I would need to plan before building it.