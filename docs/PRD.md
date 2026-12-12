
# Requirements

| Field | Details |
|---|---|
| **Product overview** | Findability problem |
| **Target date** | May 17, 2027 |
| **Document status** | FINAL |
| **Team members** | A.Dewa Fortuna Mogot, Michele Stevany Venda Dati |
| **Quick links** | [GitHub Repository](https://github.com/mchlstvny/AFL3-Agile-Team5) |
| **Designs** | [Figma Design](https://www.figma.com/design/YpTttxJeVgn59ZM4fODTLd/Team-5-Agile-Cedx?node-id=0-1&t=YZcZ2Or1qG8eUcfj-1) |
| **Loom demo** | - |
| **Work tracker** | [Jira Project](https://mstevany.atlassian.net/jira/software/projects/AFL3/summary) |

## Objective

This project aims to improve the UC Student Portal (CEdX) with a particular focus on navigation and service findability. The existing navigation structure, multiple submenu categories, and an unintuitive / unconventional process for saving frequently accessed information and services may make it difficult for students to navigate and use the portal efficiently (Evidence Memo, E01-E03). Additionally, the limited availability of User Guides and repetitive information in search results may make it harder for students to find the services and guidance they need. By addressing these issues, this project aims to make navigation, search, and access to frequently used services and information easier, providing a more intuitive and efficient digital academic experience for students. Other observed usability issues include the AI assistant covering most of the screen without a minimized option, similar menu names that lead to different services, and User Guides that are not consistently available across pages (Evidence Memo, E06-E08).

## Success Metrics

List project goals and the metrics you'll use to judge its success.

| Goal | Metric |
|---|---|
| Improve service findability | At least 90% of students can find the service they are looking for within 30 seconds |
| Improve search discoverability | At least 90% of students can locate and use the search bar without assistance |
| Simplify the bookmaking process | At least 90% of students can save frequently used pages to Favorites without assistance |
| Improve User Guides accessibility and findability | At least 90% of students can find the instructions they need within 30 seconds |
| Improve search result clarity | At least 90% of students can identify the correct service from search results |
| Improve AI assistant usability | At least 90% of students can follow the AI assistant’s instructions while navigating the portal without needing to close and reopen it. |
| Improve menu name clarity | At least 90% of students can distinguish between similarly named services and select the correct one without assistance |

## Assumptions

| Assumption | Type |
|---|---|
| Students may prefer to manually search for services through the navigation menu | User |
| Students may recognize the Favorites icon but may not know how to save a page to Favorites | User |
| Students may have difficulty locating specific services due to the large number of menu and submenu options | User |
| Students may overlook the existing search bar or be unaware of its purpose | User |
| Students may have difficulty finding instructions for other menu features because the existing User Guides mainly cover the My Information menu only | User |
| Students may find it difficult to identify the correct service from search results due to similar menu names and repetitive information | User |
| Students may find it inconvenient to follow the AI assistant’s instructions because the window covers most of the screen and cannot be minimized | User |
| Students may have difficulty distinguishing between services with identical or similar menu names across different categories | User |
| Students may be unsure how to use certain features because User Guides are not available on every page | User |
| The proposed navigation improvements can be developed and evaluated using a standalone prototype with mock data | Technical |
| Existing academic services will remain unchanged, with improvements focused on how students discover and access them | Product |

## Milestones

Jira Timeline URL: [AFL3 Jira Timeline](https://mstevany.atlassian.net/jira/software/projects/AFL3/boards/37/timeline)

## Requirements

| Requirement | User Story | Importance | Jira Key | Notes |
|---|---|---|---|---|
| Search bar in the main menu sidebar | As a student, I want the search bar to be available in the main menu so that I can find features without opening multiple submenus. | HIGH | [AFL3-6](https://mstevany.atlassian.net/browse/AFL3-6) | E01 - Must |
| Live search results while typing | As a student, I want search results to appear as I type so that I can find services without entering their full names. | LOW | [AFL3-7](https://mstevany.atlassian.net/browse/AFL3-7) | E01 - Could |
| Favorite button on every page | As a student, I want to see a Favorites button on the page I am visiting so that I can save it quickly. | HIGH | [AFL3-8](https://mstevany.atlassian.net/browse/AFL3-8) | E03 - Must |
| Add pages to Favorites without opening them | As a student, I want to add a page to Favorites directly from the menu so that I can save it without opening the page first. | LOW | [AFL3-9](https://mstevany.atlassian.net/browse/AFL3-9) | E03 - Could |
| Favorites section at the top of the main menu | As a student, I want my favorite pages to appear at the top of the main menu so that I can access frequently used services more quickly. | LOW | [AFL3-10](https://mstevany.atlassian.net/browse/AFL3-10) | E03 - Could |
| Simplified search result display | As a student, I want search results to show shorter descriptions and less prominent menu paths so that I can scan the results more easily. | MEDIUM | [AFL3-11](https://mstevany.atlassian.net/browse/AFL3-11) | E05 - Should |
| Clear service labels in search results | As a student, I want search results to clearly identify each service so that I can distinguish between results with similar names. | LOW | [AFL3-12](https://mstevany.atlassian.net/browse/AFL3-12) | E05 - Could |
| User Guides available on every page | As a student, I want User Guides to be available on every page so that I can understand how to use features without asking for assistance. | LOW | [AFL3-13](https://mstevany.atlassian.net/browse/AFL3-13) | E08 - Could |
| User Guides in the main menu sidebar | As a student, I want to access User Guides from the main menu so that I can understand a service before visiting its page. | MEDIUM | [AFL3-14](https://mstevany.atlassian.net/browse/AFL3-14) | E04 - Should |
| Search suggestions for misspelled keywords | As a student, I want the search feature to suggest possible matches when I misspell a keyword so that I can still find the service I need. | LOW | [AFL3-15](https://mstevany.atlassian.net/browse/AFL3-15) | E05 - Could |
| Suggestion to add frequently visited pages to Favorites | As a student, I want to receive a suggestion to save frequently visited pages to Favorites so that I can access them more easily in the future. | MEDIUM | [AFL3-16](https://mstevany.atlassian.net/browse/AFL3-16) | E03 - Should |
| Recently visited pages | As a student, I want to see the pages I have recently visited so that I can return to them quickly when needed. | MEDIUM | [AFL3-17](https://mstevany.atlassian.net/browse/AFL3-17) | Related to service findability - Should |
| Consistent page interface | As a student, I want a consistent interface across the portal so that I can navigate different pages without confusion. | LOW | [AFL3-18](https://mstevany.atlassian.net/browse/AFL3-18) | UX consistency - Could |
| Guided tour for main features | As a student, I want to be introduced to the portal's main features so that I can understand how to use them before I need them. | MEDIUM | [AFL3-19](https://mstevany.atlassian.net/browse/AFL3-19) | E04 - Should |
| Minimized AI assistant window | As a student, I want to minimize the AI assistant into a smaller window so that I can follow its instructions while navigating the portal. | HIGH | [AFL3-20](https://mstevany.atlassian.net/browse/AFL3-20) | E06 - Must |
| Remove pages from Favorites without opening them | As a student, I want to remove pages from Favorites directly from my Favorites list so that I can manage my saved pages more efficiently. | HIGH | [AFL3-21](https://mstevany.atlassian.net/browse/AFL3-21) | E03 - Must |
| Reorder favorite pages | As a student, I want to rearrange my favorite pages so that I can place the services I use most frequently at the top of the list. | LOW | [AFL3-22](https://mstevany.atlassian.net/browse/AFL3-22) | E03 - Could |
| Clear and distinct menu names | As a student, I want menu names to clearly describe their functions so that I can distinguish between similar services and choose the correct one. | MEDIUM | [AFL3-23](https://mstevany.atlassian.net/browse/AFL3-23) | E07 - Should |
| User Guides for other menu categories | As a student, I want User Guides to explain features beyond the My Information menu so that I can understand how to use other services. | MEDIUM | [AFL3-24](https://mstevany.atlassian.net/browse/AFL3-24) | E04 - Should |
| Simplified menu categorization | As a student, I want services to be grouped into clearer categories so that I can find the menu I need without navigating through too many submenus. | MEDIUM | [AFL3-25](https://mstevany.atlassian.net/browse/AFL3-25) | E02 - Should |

## Out of Scope

The following features are excluded from the current project scope and may be considered for future development:

- The project will use mock data and will not integrate with the university's existing authentication system or access real student information.
- Enhancing the AI assistant's knowledge, response accuracy, and feedback messages (such as "Was this helpful?") is excluded. The project will only focus on improving the assistant's interface and window controls.
- Developing a separate mobile application or mobile app mockup is excluded. The project focuses on improving the existing web-based portal.
- The project will only cover guided tours for selected main features rather than providing a complete walkthrough of every feature in the portal.

## Design

Figma URL:

[Team 5 Agile CEdX — Figma Design](https://www.figma.com/design/YpTttxJeVgn59ZM4fODTLd/Team-5-Agile-Cedx?node-id=0-1&t=YZcZ2Or1qG8eUcfj-1)

## Open Questions

| Open Question | Owner or Decision Path | Answer | Date Answered |
|---|---|---|---|
| How might we make users more aware of search features? | Dewa, looking at the problem and trying to search for a way to solve it | Reposition the search bar to the main menu | Dec 3, 2026 |
| How might we improve the AI response? | Dewa, after seeing the AI's lack of information about the CedX, we decide this is a better option than letting people keep asking it questions it doesn't know | We can make ready-made answer | Dec 3, 2026 |
| How might we make student have easier time following the AI guidance? | Dewa, looking at the difficulty and various submenus on the main menu, we figured people might have a hard time following the guidance | Add an option or make the AI chatbot to be minimize and not take all the screen. | Dec 3, 2026 |
| How might we make users more aware of favorites page feature? | Michele and Dewa discussed where to put the star | Add a star sign button on the top right on each page and make it highlighted each time when opening the page | Dec 3, 2026 |
| How might we improve the search result information given | Michele found out how bloated the information was when using the search result | Change the main focus search result from the location of the features page to the description | Dec 3, 2026 |
| How might we inform student on what the page used for and how to use it? | Michele found out that the user guide is available on some pages but missing on others. Its placement also makes it difficult for students to notice that it is there. | Add a user guide on every page to explain what each page is used for and how to use it. | Dec 3, 2026 |

## Reference Links

- [Evidence Memo](https://docs.google.com/document/d/1Mk1yAubst7kBs1sJ-X1lUbb2S2GmrLd1bfiGaMl52dw/edit?usp=sharing)
- [Ciputra Education digital eXperience](https://employee.ciputra.ac.id/library_catalogl/index)
