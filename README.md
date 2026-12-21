# Who Gets Left Out? Searching for Gaps in Digital History

With Student Life Archive, students can examine different perspectives of life on campus throughout history. For example, a photo might capture the individuals in a protest. Perhaps an interview could tell you the reasoning behind their protest. Use the Internet Archive and the Library of Congress in your research. Take note of the dates of the sources you find and generate questions to record with each of your sources.
## Try a search

1. At Home you can search for “college students” or select Student protests from the topic slider.
2. At Search you can filter by collection, type of material or date range. You can also click on one of the bars on the timeline to zoom in on a particular date range.
3. By viewing a record you can see a description of the item and also link through to the item in its original location. Where material is held by the Internet Archive you can also see what files are available for that record.
4. You can add an annotation and then go back to your Notebook where you can amend, delete or download the annotation. The About page tells you more about the project while the Help page provides some examples.
An empty decade means the loaded results contain no dated sources for those years. Try different keywords, another archive or more results before drawing a conclusion.

## Target browsers

The desktop targets are current Chrome, Firefox, Edge and Safari. The mobile targets are Safari on iOS and Chrome on Android. The date list provides a keyboard alternative to the chart.

[Developer Manual](#developer-manual) · [Detailed setup, API examples and test guide](docs/Developer-Manual.md)

## Developer Manual

### Install and start

Install Node.js 22.12 or newer with npm. Open a terminal in the folder containing `package.json`. 

```sh
npm ci
npm test
npm start
```
### Connect Supabase

The `SUPABASE_URL` and `SUPABASE_KEY` environment variables need to be set either in your server's environment or in a `.env` file locally. These should be the URL and publishable key from the Supabase project we are using already. Remember to restart your server on any environment variable changes. We will be using the `saved_items` table that already exists in the project. If these environment variables are not set then a copy of your notes will be saved locally in the browser. Have a look at the message in Notebook to see where your notes are being saved - we need to make sure that this is being saved in the database before we use it.
### Routes

| HTTP Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/`, `/index.html`, `/Customers.html` | Display the Home page. |
| GET | `/search.html`, `/about.html`, `/help.html`, `/notebook.html` | Display the page specified in the URL. |
| GET | `/Customers.js`, `/swiper.js`, `/swiper.css`, `/chart.js` | Provide client-side code for the application, the topic slider and the timeline. |
| GET | `/api/featured` | Get a set of 30 featured items from the Library of Congress. |
| GET | `/api/search` | Perform a keyword, date, type and page search of the selected third-party catalogue. |
| GET | `/api/record` | Retrieve metadata and files from the Internet Archive for a given item identifier. |
| GET | `/api/image` | Retrieve an item's thumbnail image from the catalogue. |
| GET | `/api/notebook` | Fetch this notebook from Supabase. |
| POST | `/api/save` | Create a bookmark, or update a note for an existing bookmark, in Supabase. |
| DELETE | `/api/notebook` | Delete a saved notebook item and its associated note. |

### Tests, limitations and next steps

Run `npm test` after changes. 

Catalogs displayed live may be sluggish in performance, or fail to display images. The application will flag alternative catalog results. As additional data is retrieved the number of items in the catalog may alter. Emptying the browser's cache will delete the notebook entry. If you intend to use a different browser, or access the site using a different URL, please first save any notes you have made.

Planned enhancements are to be able to restore a notebook, to compare two catalogs with each other and to use different date fields for the date of an event in history and the date that it was documented.
