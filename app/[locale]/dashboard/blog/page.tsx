import Articles, { type ArticleFilter } from "../components/Articles"
import LocaleLink from "../../components/LocaleLink"

const FILTERS: ArticleFilter[] = ['all', 'scheduled', 'published']

const Blog = ({ searchParams }: { searchParams: { page?: string; status?: string } }) => {
    const page = Math.max(1, Math.floor(Number(searchParams.page)) || 1)
    const status: ArticleFilter = FILTERS.includes(searchParams.status as ArticleFilter) ? searchParams.status as ArticleFilter : 'all'

    return (
        <div className='dashboard-container py-5 lg:py-10 space-y-10'>
            <div className='flex justify-between items-center'>
                <h4 className='font-bold text-lg md:text-xl lg:text-2xl'>Blog</h4>
                <LocaleLink
                    className='bg-blue-500 text-white px-5 py-2 rounded-md uppercase'
                    href='/dashboard/blog/article' >
                    Add article
                </LocaleLink>
            </div>
            <Articles page={page} filter={status} />
        </div>
    )
}

export default Blog
