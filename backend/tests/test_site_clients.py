from conftest import bearer, login


def test_client_directory_uses_published_content_and_accepts_empty_list(client, env):
    manager = bearer(login(client, "t_manager"))
    visitor = bearer(login(client, "t_appa"))
    admin_url = "/api/v1/site-content/admin/clients"
    public_url = "/api/v1/site-content/public"

    result = client.get(admin_url, headers=manager)
    assert result.status_code == 200, result.text
    assert [item["name"] for item in result.json()["defaults"]["items"]] == ["بیمه ملت", "سایپا", "بانک مسکن"]
    content = {"items": [{
        "name": "مشتری آزمایشی",
        "website": "https://example.org/",
        "img": "/client-logos/saipa.png",
        "desc": "معرفی کوتاه",
    }]}
    assert client.put(admin_url, headers=visitor, json={"content": content}).status_code == 403
    assert client.put(admin_url, headers=manager, json={"content": content}).status_code == 200
    assert client.get(public_url).json()["clients"] is None
    result = client.post(f"{admin_url}/publish", headers=manager)
    assert result.status_code == 200, result.text
    assert client.get(public_url).json()["clients"] == content

    content["items"][0]["website"] = "javascript:alert(1)"
    assert client.put(admin_url, headers=manager, json={"content": content}).status_code == 422
    content["items"][0].update(website="https://example.org/", img="//external.example/logo.png")
    assert client.put(admin_url, headers=manager, json={"content": content}).status_code == 422

    empty = {"items": []}
    assert client.put(admin_url, headers=manager, json={"content": empty}).status_code == 200
    assert client.post(f"{admin_url}/publish", headers=manager).status_code == 200
    assert client.get(public_url).json()["clients"] == empty
    assert client.post(f"{admin_url}/reset", headers=manager).status_code == 200
