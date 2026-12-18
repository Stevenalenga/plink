"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { ShareButton } from "@/components/share-button"

type Product = {
  id: string
  title: string
  description: string
  price: number | null
  currency: string
  visibility: string
  expires_at: string
  product_images?: Array<{ url: string }>
}

export default function SellzonePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    api("/api/products")
      .then(setProducts)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <div className="container space-y-6 py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sellzone</h1>
          <p className="text-muted-foreground">Products pinned on the map for up to 7 days.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/sellzone/mine">My ads</Link>
          </Button>
          <Button asChild>
            <Link href="/sellzone/new">New ad</Link>
          </Button>
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <Card key={product.id} className="flex h-full flex-col overflow-hidden">
            <Link href={`/sellzone/${product.id}`} className="flex flex-1 flex-col">
              {product.product_images?.[0]?.url ? (
                <img src={product.product_images[0].url} alt="" className="h-40 w-full object-cover" />
              ) : null}
              <CardHeader>
                <CardTitle>{product.title}</CardTitle>
                <CardDescription>
                  {product.price != null ? `${product.currency} ${product.price}` : "Price on request"} · {product.visibility}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-3 text-sm text-muted-foreground">{product.description}</p>
                <p className="mt-2 text-xs text-muted-foreground">Until {new Date(product.expires_at).toLocaleString()}</p>
              </CardContent>
            </Link>
            <CardFooter>
              <ShareButton title={product.title} text={product.description} url={`/sellzone/${product.id}`} />
            </CardFooter>
          </Card>
        ))}
      </div>
      {products.length === 0 && !error ? <p className="text-sm text-muted-foreground">No active ads yet.</p> : null}
    </div>
  )
}
