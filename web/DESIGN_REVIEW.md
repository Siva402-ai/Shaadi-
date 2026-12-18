# Frontend redesign notes

The organizer's first screen now explains the task as four steps: inspect the venue, review guests, set rules, and generate or adjust a seating plan. The sidebar keeps those steps visible. Counts and solver status come from the API response.

Visual direction: deep navy navigation, ivory-white surfaces, warm amber actions, cool blue information, and green accessibility states. Segoe UI / Inter / system font stack keeps text readable without a network font dependency. The colors in the supplied architectural image guided the table vocabulary.

Reference review:
- Planning.Wedding emphasizes a short guest → room → automatic seating → adjust → print workflow, which informed the new overview. https://planning.wedding/seating-chart
- The exact Keyvent space calculator page was inaccessible from the browsing tool. An accessible Keyvent calculator page uses grouped steps, visible guest counts, and simple preset actions. https://www.keyvent.in/wedding-calculator/

The attached architecture drawing specifies a 56-table, 436-seat hall. The current solver demo has 46 tables and 444 seats. A direct swap of the 56-table geometry made the current 400-guest seed infeasible because its guest requirements were authored for the original hall. The live dataset is therefore unchanged; the 56-table migration requires a matching fixture and solver validation. The image is a design reference, not a rendered or pasted venue map.

The overview and global navigation are implemented. The venue, guest, plan, and repair screens retain their existing controls and need further redesign and workflow testing.
